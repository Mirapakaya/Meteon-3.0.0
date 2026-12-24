import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const script = readFileSync(resolve(process.cwd(), 'public/theme-init.js'), 'utf8');

function runThemeInit(saved: Record<string, unknown> | null, systemDark: boolean) {
  const dataset: Record<string, string> = {};
  const style: Record<string, string> = {};
  const storage = new Map<string, string>();
  if (saved) storage.set('meteon.preferences', JSON.stringify(saved));
  const fn = new Function(
    'window',
    'document',
    'localStorage',
    script,
  );
  fn(
    {
      matchMedia: () => ({ matches: systemDark }),
    },
    {
      documentElement: { dataset, style },
    },
    {
      getItem: (key: string) => storage.get(key) ?? null,
    },
  );
  return { dataset, style };
}

describe('cold-launch theme init', () => {
  it('honors all four app/system combinations before first paint', () => {
    expect(runThemeInit({ theme: 'dark' }, false).dataset.theme).toBe('dark');
    expect(runThemeInit({ theme: 'dark' }, true).dataset.theme).toBe('dark');
    expect(runThemeInit({ theme: 'light' }, true).dataset.theme).toBe('light');
    expect(runThemeInit({ theme: 'light' }, false).dataset.theme).toBe('light');
  });

  it('falls back to system theme when app theme is system or unset', () => {
    expect(runThemeInit({ theme: 'system' }, true).dataset.theme).toBe('dark');
    expect(runThemeInit({ theme: 'system' }, false).dataset.theme).toBe('light');
    expect(runThemeInit(null, true).dataset.theme).toBe('dark');
    expect(runThemeInit(null, false).dataset.theme).toBe('light');
  });

  it('restores saved palette before first paint', () => {
    const out = runThemeInit({ theme: 'dark', palette: 'nord' }, false);
    expect(out.dataset.theme).toBe('dark');
    expect(out.dataset.palette).toBe('nord');
    expect(out.style.colorScheme).toBe('dark');
  });
});
