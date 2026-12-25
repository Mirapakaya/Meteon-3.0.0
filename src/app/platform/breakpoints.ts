import { useEffect, useState } from 'react';

export const PHONE_MAX = 699;
export const TABLET_MIN = 700;
export const TABLET_MAX = 1099;
export const DESKTOP_MIN = 1100;

export type ViewportTier = 'phone' | 'tablet' | 'desktop';

export function tierForWidth(width: number): ViewportTier {
  if (width <= PHONE_MAX) return 'phone';
  if (width <= TABLET_MAX) return 'tablet';
  return 'desktop';
}

export function isPhoneWidth(width: number): boolean {
  return width <= PHONE_MAX;
}

export function isPhoneViewport(): boolean {
  return typeof window !== 'undefined' && isPhoneWidth(window.innerWidth);
}

export function useViewportTier(): ViewportTier {
  const [tier, setTier] = useState<ViewportTier>(() =>
    typeof window === 'undefined' ? 'desktop' : tierForWidth(window.innerWidth),
  );

  useEffect(() => {
    const update = () => setTier(tierForWidth(window.innerWidth));
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  return tier;
}

/** True when an on-screen mobile keyboard shrinks the visual viewport significantly. */
export function useKeyboardOpen(): boolean {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const update = () => {
      const hidden = window.innerHeight - vv.height;
      setOpen(isPhoneViewport() && hidden > 140);
    };
    update();
    vv.addEventListener('resize', update);
    window.addEventListener('resize', update);
    return () => {
      vv.removeEventListener('resize', update);
      window.removeEventListener('resize', update);
    };
  }, []);

  return open;
}
