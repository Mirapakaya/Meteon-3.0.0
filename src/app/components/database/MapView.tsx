import { MapPin } from 'lucide-react';
import { displayTitle } from '../../../core/model';
import type { PageMeta } from '../../../core/model';

export interface GeoPoint {
  page: PageMeta;
  lat: number;
  lon: number;
  label: string;
}

export function extractGeoPoints(rows: PageMeta[], placePropId: string): GeoPoint[] {
  const out: GeoPoint[] = [];
  for (const row of rows) {
    const raw = row.properties?.[placePropId];
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const rec = raw as Record<string, unknown>;
    const lat = typeof rec.lat === 'number' ? rec.lat : null;
    const lon = typeof rec.lng === 'number' ? rec.lng : typeof rec.lon === 'number' ? rec.lon : null;
    if (lat === null || lon === null || !Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const label = typeof rec.name === 'string' && rec.name.trim() ? rec.name.trim() : displayTitle(row);
    out.push({ page: row, lat: Math.max(-90, Math.min(90, lat)), lon: Math.max(-180, Math.min(180, lon)), label });
  }
  return out;
}

export function projectToSvg(lat: number, lon: number, width = 720, height = 360): { x: number; y: number } {
  const x = ((lon + 180) / 360) * width;
  const y = ((90 - lat) / 180) * height;
  return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 };
}

/**
 * Fully offline equirectangular SVG map plot for database place properties.
 * Makes zero tile or external network requests.
 */
export function MapView({
  rows,
  placePropId,
  onOpenRow,
}: {
  rows: PageMeta[];
  placePropId: string;
  onOpenRow: (id: string) => void;
}) {
  const points = extractGeoPoints(rows, placePropId);
  const width = 720;
  const height = 360;

  return (
    <div className="db-map-view" data-offline="true">
      <svg className="db-map-canvas" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Offline map view">
        {[0.25, 0.5, 0.75].map((f) => (
          <line key={`h-${f}`} x1={0} y1={height * f} x2={width} y2={height * f} stroke="var(--border)" strokeWidth={1} />
        ))}
        {[0.25, 0.5, 0.75].map((f) => (
          <line key={`v-${f}`} x1={width * f} y1={0} x2={width * f} y2={height} stroke="var(--border)" strokeWidth={1} />
        ))}
        {points.map((pt) => {
          const { x, y } = projectToSvg(pt.lat, pt.lon, width, height);
          return (
            <g
              key={pt.page.id}
              transform={`translate(${x}, ${y})`}
              style={{ cursor: 'pointer' }}
              onClick={() => onOpenRow(pt.page.id)}
            >
              <circle r={6} fill="var(--accent)" />
              <circle r={11} fill="var(--accent-soft)" />
              <title>{pt.label}</title>
            </g>
          );
        })}
      </svg>
      {points.length === 0 ? (
        <p className="muted small">No rows have coordinates in this place property yet.</p>
      ) : (
        <div className="db-map-list">
          {points.map((pt) => (
            <button key={pt.page.id} type="button" className="button small" onClick={() => onOpenRow(pt.page.id)}>
              <MapPin size={14} /> {pt.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
