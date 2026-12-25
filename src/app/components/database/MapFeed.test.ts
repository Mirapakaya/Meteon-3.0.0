import { describe, expect, it } from 'vitest';
import { newPageMeta } from '../../../core/model';
import type { PropValue } from '../../../core/model';
import { extractGeoPoints, projectToSvg } from './MapView';
import { sortFeedRows } from './FeedView';

describe('offline MapView and FeedView helpers', () => {
  it('projects coordinates deterministically without network requests', () => {
    expect(projectToSvg(0, 0, 720, 360)).toEqual({ x: 360, y: 180 });
    expect(projectToSvg(90, -180, 720, 360)).toEqual({ x: 0, y: 0 });
    expect(projectToSvg(-90, 180, 720, 360)).toEqual({ x: 720, y: 360 });
  });

  it('extracts valid place coordinates and skips rows missing coordinates', () => {
    const a = {
      ...newPageMeta({ id: 'p1', parentId: null, title: 'Tokyo', updatedAt: 100 }),
      properties: { loc: { name: 'Shibuya', lat: 35.6595, lng: 139.7004 } as unknown as PropValue },
    };
    const b = newPageMeta({ id: 'p2', parentId: null, title: 'No coords', updatedAt: 200 });
    const pts = extractGeoPoints([a, b], 'loc');
    expect(pts).toHaveLength(1);
    expect(pts[0]?.label).toBe('Shibuya');
  });

  it('sorts feed rows newest-first', () => {
    const older = newPageMeta({ id: 'o', parentId: null, title: 'Older', updatedAt: 1000 });
    const newer = newPageMeta({ id: 'n', parentId: null, title: 'Newer', updatedAt: 5000 });
    expect(sortFeedRows([older, newer]).map((r) => r.id)).toEqual(['n', 'o']);
  });
});
