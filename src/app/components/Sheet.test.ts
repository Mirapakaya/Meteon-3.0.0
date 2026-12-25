import { describe, expect, it } from 'vitest';
import { shouldDismissDrag } from './Sheet';

describe('Sheet drag-to-dismiss threshold', () => {
  it('dismisses on large drag or quick downward flick', () => {
    expect(shouldDismissDrag(120, 0)).toBe(true);
    expect(shouldDismissDrag(50, 0.8)).toBe(true);
    expect(shouldDismissDrag(30, 0.2)).toBe(false);
    expect(shouldDismissDrag(80, 0.1)).toBe(false);
  });
});
