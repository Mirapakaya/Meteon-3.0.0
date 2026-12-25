import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sourceSvgPath = path.join(root, 'public', 'icon.svg');

const METEOR_PURPLE = '#111111';
const LUNAR_WHITE = '#FFFFFF';
const MONOCHROME_WHITE = '#FFFFFF';

const SAFE_ZONE_DP = 33;
const CANVAS_DP = 108;
const FOREGROUND_GLYPH_DP = 46; // 42.6% of 108dp
const LEGACY_GLYPH_FRAC = 0.64;
const ROUND_GLYPH_FRAC = 0.6;

const ANDROID_ROOTS = [
  path.join(root, 'src-tauri', 'icons', 'android'),
  path.join(root, 'src-tauri', 'gen', 'android', 'app', 'src', 'main', 'res'),
];

const DENSITIES: Record<string, { legacy: number; adaptive: number }> = {
  'mipmap-mdpi': { legacy: 48, adaptive: 108 },
  'mipmap-hdpi': { legacy: 72, adaptive: 162 },
  'mipmap-xhdpi': { legacy: 96, adaptive: 216 },
  'mipmap-xxhdpi': { legacy: 144, adaptive: 324 },
  'mipmap-xxxhdpi': { legacy: 192, adaptive: 432 },
};

function extractMarkPath(svgText: string): { viewBox: [number, number, number, number]; d: string } {
  const vbMatch = svgText.match(/viewBox="([^"]+)"/);
  const vb = vbMatch ? vbMatch[1].trim().split(/\s+/).map(Number) : [0, 0, 64, 64];
  if (vb.length !== 4 || vb.some(Number.isNaN)) {
    throw new Error(`Invalid viewBox in ${sourceSvgPath}`);
  }
  const pathMatch = svgText.match(/<path[^>]*\sd="([^"]+)"/);
  if (!pathMatch) {
    throw new Error(`Could not find <path d="..."> in ${sourceSvgPath}`);
  }
  return { viewBox: [vb[0], vb[1], vb[2], vb[3]], d: pathMatch[1] };
}

interface BBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
  cx: number;
  cy: number;
}

async function measureGlyphBBox(
  d: string,
  viewBox: [number, number, number, number],
  probeSize = 1024,
): Promise<BBox> {
  const [vx, vy, vw, vh] = viewBox;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${probeSize}" height="${probeSize}" viewBox="${vx} ${vy} ${vw} ${vh}"><path d="${d}" fill="#FFFFFF"/></svg>`;
  const { data, info } = await sharp(Buffer.from(svg))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  let minX = info.width;
  let minY = info.height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      const a = data[(y * info.width + x) * 4 + 3];
      if (a > 0) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) {
    throw new Error('Rendered glyph is empty');
  }
  const sx = vw / info.width;
  const sy = vh / info.height;
  const bx0 = vx + minX * sx;
  const by0 = vy + minY * sy;
  const bx1 = vx + (maxX + 1) * sx;
  const by1 = vy + (maxY + 1) * sy;
  return {
    minX: bx0,
    minY: by0,
    maxX: bx1,
    maxY: by1,
    width: bx1 - bx0,
    height: by1 - by0,
    cx: (bx0 + bx1) / 2,
    cy: (by0 + by1) / 2,
  };
}

function buildCenteredGlyphSvg(
  d: string,
  bbox: BBox,
  canvasSize: number,
  glyphFrac: number,
  fill: string,
  background?: string,
): string {
  const span = Math.max(bbox.width, bbox.height);
  const scale = (canvasSize * glyphFrac) / span;
  const tx = canvasSize / 2 - bbox.cx * scale;
  const ty = canvasSize / 2 - bbox.cy * scale;
  const bg = background ?? '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${canvasSize}" height="${canvasSize}" viewBox="0 0 ${canvasSize} ${canvasSize}">${bg}<path d="${d}" fill="${fill}" transform="translate(${tx.toFixed(4)} ${ty.toFixed(4)}) scale(${scale.toFixed(6)})"/></svg>`;
}

async function assertSafeZone(pngBuffer: Buffer, size: number, label: string): Promise<number> {
  const { data, info } = await sharp(pngBuffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const cx = info.width / 2;
  const cy = info.height / 2;
  const limitPx = (SAFE_ZONE_DP / CANVAS_DP) * size;
  let maxDistPx = 0;
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      const a = data[(y * info.width + x) * 4 + 3];
      if (a > 0) {
        const dist = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        if (dist > maxDistPx) maxDistPx = dist;
      }
    }
  }
  const maxDistDp = (maxDistPx / size) * CANVAS_DP;
  if (maxDistPx > limitPx) {
    throw new Error(
      `${label} (${size}px) exceeds Android safe zone: max radius ${maxDistDp.toFixed(2)}dp > ${SAFE_ZONE_DP}dp`,
    );
  }
  return maxDistDp;
}

async function renderMaskPreview(
  outPath: string,
  fgPng432: Buffer,
  monoPng432: Buffer,
): Promise<void> {
  const tile = 220;
  const gap = 30;
  const pad = 36;
  const cols = 4;
  const totalW = pad * 2 + tile * cols + gap * (cols - 1);
  const totalH = pad * 2 + tile + 48;

  const cropViewport = async (buf: Buffer) =>
    sharp(buf)
      .resize(Math.round((tile * 108) / 72), Math.round((tile * 108) / 72))
      .extract({
        left: Math.round((tile * 18) / 72),
        top: Math.round((tile * 18) / 72),
        width: tile,
        height: tile,
      })
      .png()
      .toBuffer();

  const fgResized = await cropViewport(fgPng432);
  const monoResized = await cropViewport(monoPng432);

  const masks: Array<{ name: string; shape: string; bg: string; fg: Buffer }> = [
    {
      name: 'Circle',
      shape: `<circle cx="${tile / 2}" cy="${tile / 2}" r="${tile / 2}" fill="#fff"/>`,
      bg: LUNAR_WHITE,
      fg: fgResized,
    },
    {
      name: 'Squircle',
      shape: `<path d="M ${tile / 2} 0 C ${tile * 0.92} 0 ${tile} ${tile * 0.08} ${tile} ${tile / 2} C ${tile} ${tile * 0.92} ${tile * 0.92} ${tile} ${tile / 2} ${tile} C ${tile * 0.08} ${tile} 0 ${tile * 0.92} 0 ${tile / 2} C 0 ${tile * 0.08} ${tile * 0.08} 0 ${tile / 2} 0 Z" fill="#fff"/>`,
      bg: LUNAR_WHITE,
      fg: fgResized,
    },
    {
      name: 'Rounded square',
      shape: `<rect width="${tile}" height="${tile}" rx="${tile * 0.22}" fill="#fff"/>`,
      bg: LUNAR_WHITE,
      fg: fgResized,
    },
    {
      name: 'Themed (Mono)',
      shape: `<circle cx="${tile / 2}" cy="${tile / 2}" r="${tile / 2}" fill="#fff"/>`,
      bg: '#111111',
      fg: monoResized,
    },
  ];

  const safeRingR = (SAFE_ZONE_DP / 72) * tile;
  const composites: sharp.OverlayOptions[] = [];
  for (let i = 0; i < masks.length; i++) {
    const m = masks[i];
    const maskSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${tile}" height="${tile}">${m.shape}</svg>`;
    const bgTile = await sharp({
      create: { width: tile, height: tile, channels: 4, background: m.bg },
    })
      .composite([{ input: m.fg }])
      .png()
      .toBuffer();
    const masked = await sharp(bgTile)
      .composite([{ input: Buffer.from(maskSvg), blend: 'dest-in' }])
      .png()
      .toBuffer();

    const x = pad + i * (tile + gap);
    composites.push({ input: masked, left: x, top: pad });

    const overlaySvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${tile}" height="${tile + 44}">
      <circle cx="${tile / 2}" cy="${tile / 2}" r="${safeRingR.toFixed(2)}" fill="none" stroke="${i === 3 ? '#F6F2EA' : '#984594'}" stroke-width="1.5" stroke-dasharray="6 5" opacity="0.75"/>
      <text x="${tile / 2}" y="${tile + 30}" text-anchor="middle" font-family="sans-serif" font-size="15" font-weight="600" fill="#F6F2EA">${m.name}</text>
    </svg>`;
    composites.push({ input: Buffer.from(overlaySvg), left: x, top: pad });
  }

  await sharp({
    create: { width: totalW, height: totalH, channels: 4, background: '#16121F' },
  })
    .composite(composites)
    .png()
    .toFile(outPath);
}

async function flattenIosIcons(): Promise<void> {
  const iosDir = path.join(root, "src-tauri", "icons", "ios");
  if (!fs.existsSync(iosDir)) return;
  for (const file of fs.readdirSync(iosDir).filter((name) => name.endsWith(".png"))) {
    const filePath = path.join(iosDir, file);
    const rgbBuf = await sharp(filePath).flatten({ background: LUNAR_WHITE }).removeAlpha().png().toBuffer();
    fs.writeFileSync(filePath, rgbBuf);
  }
}

async function main(): Promise<void> {
  const svgText = fs.readFileSync(sourceSvgPath, 'utf8');
  const { viewBox, d } = extractMarkPath(svgText);
  const bbox = await measureGlyphBBox(d, viewBox, 1024);
  console.log(
    `Glyph bbox in viewBox: ${bbox.width.toFixed(2)}x${bbox.height.toFixed(2)} at (${bbox.cx.toFixed(2)}, ${bbox.cy.toFixed(2)})`,
  );

  const adaptiveFrac = FOREGROUND_GLYPH_DP / CANVAS_DP;
  const adaptiveXml = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
  <background android:drawable="@color/ic_launcher_background"/>
  <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
  <monochrome android:drawable="@mipmap/ic_launcher_monochrome"/>
</adaptive-icon>
`;
  const bgXml = `<?xml version="1.0" encoding="utf-8"?>
<resources>
  <color name="ic_launcher_background">${LUNAR_WHITE}</color>
</resources>
`;

  let maxSeenDp = 0;
  let fg432: Buffer | null = null;
  let mono432: Buffer | null = null;

  for (const [folder, { legacy, adaptive }] of Object.entries(DENSITIES)) {
    const fgSvg = buildCenteredGlyphSvg(d, bbox, adaptive, adaptiveFrac, METEOR_PURPLE);
    const monoSvg = buildCenteredGlyphSvg(d, bbox, adaptive, adaptiveFrac, MONOCHROME_WHITE);

    const fgBuf = await sharp(Buffer.from(fgSvg)).png().toBuffer();
    const monoBuf = await sharp(Buffer.from(monoSvg)).png().toBuffer();

    const fgDp = await assertSafeZone(fgBuf, adaptive, `${folder}/ic_launcher_foreground`);
    const monoDp = await assertSafeZone(monoBuf, adaptive, `${folder}/ic_launcher_monochrome`);
    maxSeenDp = Math.max(maxSeenDp, fgDp, monoDp);
    if (adaptive === 432) {
      fg432 = fgBuf;
      mono432 = monoBuf;
    }

    const tilePad = legacy * 0.04;
    const tileInner = legacy - tilePad * 2;
    const tileRx = legacy * 0.22;
    const legacyBg = `<rect x="${tilePad.toFixed(2)}" y="${tilePad.toFixed(2)}" width="${tileInner.toFixed(2)}" height="${tileInner.toFixed(2)}" rx="${tileRx.toFixed(2)}" fill="${LUNAR_WHITE}"/>`;
    const legacySvg = buildCenteredGlyphSvg(d, bbox, legacy, LEGACY_GLYPH_FRAC, METEOR_PURPLE, legacyBg);
    const legacyBuf = await sharp(Buffer.from(legacySvg)).png().toBuffer();

    const roundBg = `<circle cx="${(legacy / 2).toFixed(2)}" cy="${(legacy / 2).toFixed(2)}" r="${(legacy / 2).toFixed(2)}" fill="${LUNAR_WHITE}"/>`;
    const roundSvg = buildCenteredGlyphSvg(d, bbox, legacy, ROUND_GLYPH_FRAC, METEOR_PURPLE, roundBg);
    const roundBuf = await sharp(Buffer.from(roundSvg)).png().toBuffer();

    for (const base of ANDROID_ROOTS) {
      const dir = path.join(base, folder);
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'ic_launcher_foreground.png'), fgBuf);
      fs.writeFileSync(path.join(dir, 'ic_launcher_monochrome.png'), monoBuf);
      fs.writeFileSync(path.join(dir, 'ic_launcher.png'), legacyBuf);
      fs.writeFileSync(path.join(dir, 'ic_launcher_round.png'), roundBuf);
    }
    console.log(
      `  ${folder}: adaptive=${adaptive}px (max radius ${Math.max(fgDp, monoDp).toFixed(2)}dp / ${SAFE_ZONE_DP}dp), legacy=${legacy}px`,
    );
  }

  for (const base of ANDROID_ROOTS) {
    const anydpi = path.join(base, 'mipmap-anydpi-v26');
    fs.mkdirSync(anydpi, { recursive: true });
    fs.writeFileSync(path.join(anydpi, 'ic_launcher.xml'), adaptiveXml);
    const values = path.join(base, 'values');
    fs.mkdirSync(values, { recursive: true });
    fs.writeFileSync(path.join(values, 'ic_launcher_background.xml'), bgXml);
  }

  const previewArg = process.argv.find((arg) => arg.startsWith('--preview='));
  if (previewArg && fg432 && mono432) {
    const outPath = previewArg.slice('--preview='.length);
    await renderMaskPreview(outPath, fg432, mono432);
    console.log(`Saved mask preview: ${outPath}`);
  }

  await flattenIosIcons();
  console.log(
    `Android & iOS icons generated cleanly (max radius ${maxSeenDp.toFixed(2)}dp, limit ${SAFE_ZONE_DP}dp).`,
  );
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
