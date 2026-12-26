import type { CSSProperties } from "react";
import { Emoji } from "./Emoji";

const PRESET_COLORS: Record<string, { bg: string; fg: string }> = {
  graphite: { bg: "#37352f", fg: "#ffffff" },
  blue: { bg: "#2383e2", fg: "#ffffff" },
  violet: { bg: "#5b2ee0", fg: "#ffffff" },
  forest: { bg: "#2f6f4f", fg: "#ffffff" },
  amber: { bg: "#b4690e", fg: "#ffffff" },
  rose: { bg: "#b03a6e", fg: "#ffffff" },
};

export function avatarPresetStyle(preset: string): CSSProperties {
  const c = PRESET_COLORS[preset] ?? PRESET_COLORS.graphite!;
  return { backgroundColor: c.bg, color: c.fg };
}

export function UserAvatar({
  avatar,
  name,
  size = 28,
  className = "",
}: {
  avatar: string;
  name: string;
  size?: number;
  className?: string;
}) {
  const initial = (name.trim()[0] || "M").toUpperCase();
  const baseStyle: CSSProperties = {
    width: size,
    height: size,
    fontSize: Math.max(11, Math.round(size * 0.44)),
  };

  if (avatar.startsWith("data:image/")) {
    return (
      <span className={`user-avatar is-image ${className}`} style={baseStyle} aria-hidden="true">
        <img src={avatar} alt="" />
      </span>
    );
  }

  if (avatar.startsWith("emoji:")) {
    const emoji = avatar.slice(6);
    return (
      <span className={`user-avatar is-emoji ${className}`} style={baseStyle} aria-hidden="true">
        <Emoji emoji={emoji} />
      </span>
    );
  }

  if (avatar.startsWith("preset:")) {
    const preset = avatar.slice(7);
    return (
      <span
        className={`user-avatar is-preset ${className}`}
        style={{ ...baseStyle, ...avatarPresetStyle(preset) }}
        aria-hidden="true"
      >
        {initial}
      </span>
    );
  }

  return (
    <span className={`user-avatar ${className}`} style={baseStyle} aria-hidden="true">
      {initial}
    </span>
  );
}

// crops and resizes a local image file to a small square data URL (kept strictly on device)
export async function resizeAvatarFile(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Please choose an image file.");
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not read the selected image."));
      el.src = url;
    });
    const size = 160;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable.");
    const min = Math.min(img.naturalWidth || size, img.naturalHeight || size);
    const sx = ((img.naturalWidth || size) - min) / 2;
    const sy = ((img.naturalHeight || size) - min) / 2;
    ctx.drawImage(img, sx, sy, min, min, 0, 0, size, size);
    const webp = canvas.toDataURL("image/webp", 0.86);
    if (webp.startsWith("data:image/webp") && webp.length <= 200_000) return webp;
    const jpeg = canvas.toDataURL("image/jpeg", 0.84);
    if (jpeg.length <= 200_000) return jpeg;
    throw new Error("Image is too large after resizing.");
  } finally {
    URL.revokeObjectURL(url);
  }
}
