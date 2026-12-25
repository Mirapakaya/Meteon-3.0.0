import { describe, expect, it } from 'vitest';
import { DESKTOP_MIN, PHONE_MAX, TABLET_MAX, TABLET_MIN, isPhoneWidth, tierForWidth } from './breakpoints';

describe('viewport breakpoints', () => {
  it('maps phone (<700), tablet (700-1099), and desktop (>=1100) consistently', () => {
    expect(PHONE_MAX).toBe(699);
    expect(TABLET_MIN).toBe(700);
    expect(TABLET_MAX).toBe(1099);
    expect(DESKTOP_MIN).toBe(1100);
    expect(tierForWidth(320)).toBe('phone');
    expect(tierForWidth(699)).toBe('phone');
    expect(tierForWidth(700)).toBe('tablet');
    expect(tierForWidth(1024)).toBe('tablet');
    expect(tierForWidth(1099)).toBe('tablet');
    expect(tierForWidth(1100)).toBe('desktop');
    expect(tierForWidth(1920)).toBe('desktop');
    expect(isPhoneWidth(699)).toBe(true);
    expect(isPhoneWidth(700)).toBe(false);
  });
});
