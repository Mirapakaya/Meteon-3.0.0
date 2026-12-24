import { describe, expect, it } from 'vitest';
import { clampFloatingBounds } from './FloatingAgentChat';

describe('clampFloatingBounds', () => {
  it('re-clamps saved offscreen bounds when the window shrinks', () => {
    const saved = { x: 1100, y: 700, width: 520, height: 600 };
    const result = clampFloatingBounds(saved, 800, 600);
    expect(result.x).toBeGreaterThanOrEqual(8);
    expect(result.y).toBeGreaterThanOrEqual(8);
    expect(result.x + result.width).toBeLessThanOrEqual(792);
    expect(result.y + result.height).toBeLessThanOrEqual(592);
  });

  it('shrinks width and height to fit small minimum windows (520x420)', () => {
    const saved = { x: 40, y: 40, width: 700, height: 600 };
    const result = clampFloatingBounds(saved, 520, 420);
    expect(result.width).toBeLessThanOrEqual(504);
    expect(result.height).toBeLessThanOrEqual(404);
    expect(result.x + result.width).toBeLessThanOrEqual(512);
    expect(result.y + result.height).toBeLessThanOrEqual(412);
  });

  it('preserves valid bounds within a large window', () => {
    const saved = { x: 100, y: 80, width: 420, height: 500 };
    expect(clampFloatingBounds(saved, 1920, 1080)).toEqual(saved);
  });
});
