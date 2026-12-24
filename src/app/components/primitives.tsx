import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { dismissToast, useUi } from '../ui';
import { dialogOpened } from '../platform/desktop';
import { getLocale, t } from '../i18n';

// Meteon meteor mark
export function Logo({ size = 20 }: { size?: number }) {
  return (
    <svg className="logo" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M22.02 1.33C19.94 2.92 12.02 9.28 9.95 10.87C9.83 10.96 9.65 10.90 9.55 10.87C9.44 10.83 9.35 10.75 9.29 10.65C9.24 10.55 9.20 10.36 9.21 10.25C9.21 10.15 9.27 10.06 9.35 9.99C10.43 9.08 14.64 5.72 15.73 4.82C15.81 4.75 15.88 4.67 15.88 4.57C15.88 4.47 15.82 4.29 15.73 4.23C15.64 4.18 15.46 4.18 15.33 4.22C13.75 4.81 8.07 6.98 6.25 7.73C5.59 8.01 4.98 8.38 4.46 8.74C3.96 9.08 3.50 9.47 3.13 9.86C2.76 10.23 2.48 10.60 2.22 11.05C1.95 11.50 1.70 12.08 1.54 12.55C1.38 12.99 1.28 13.38 1.23 13.85C1.18 14.38 1.20 15.33 1.21 15.74C1.22 15.95 1.26 16.22 1.32 16.34C1.36 16.43 1.49 16.46 1.57 16.48C1.64 16.49 1.72 16.48 1.76 16.42C1.94 16.18 2.30 15.50 2.64 15.04C2.99 14.58 3.57 13.92 3.86 13.62C4.01 13.45 4.23 13.27 4.36 13.21C4.45 13.16 4.57 13.21 4.66 13.24C4.74 13.28 4.83 13.35 4.86 13.45C4.90 13.55 4.93 13.72 4.86 13.85C4.72 14.09 4.29 14.56 4.04 14.94C3.78 15.33 3.50 15.82 3.33 16.14C3.21 16.38 3.11 16.59 3.02 16.84C2.92 17.12 2.79 17.52 2.73 17.84C2.66 18.15 2.63 18.45 2.64 18.73C2.64 19.01 2.67 19.28 2.73 19.53C2.80 19.78 2.91 20.03 3.02 20.23C3.13 20.42 3.26 20.58 3.42 20.73C3.60 20.88 3.84 21.04 4.06 21.15C4.28 21.25 4.51 21.31 4.76 21.35C5.02 21.39 5.39 21.39 5.66 21.37C5.90 21.36 6.12 21.34 6.35 21.26C6.74 21.15 7.52 20.86 7.95 20.66C8.32 20.49 8.61 20.30 8.95 20.07C9.33 19.81 9.98 19.27 10.24 19.11C10.33 19.06 10.45 19.07 10.54 19.11C10.65 19.17 10.80 19.35 10.86 19.43C10.90 19.49 10.89 19.56 10.88 19.63C10.87 19.70 10.85 19.78 10.79 19.83C10.52 20.10 9.72 20.88 9.25 21.25C8.82 21.59 8.18 21.90 7.95 22.08C7.88 22.14 7.85 22.25 7.84 22.32C7.83 22.40 7.86 22.47 7.90 22.52C7.93 22.58 7.98 22.65 8.05 22.66C8.34 22.69 9.11 22.73 9.65 22.67C10.18 22.62 10.78 22.49 11.24 22.35C11.68 22.22 12.06 22.05 12.44 21.85C12.82 21.65 13.18 21.43 13.54 21.16C13.89 20.89 14.27 20.55 14.57 20.23C14.88 19.91 15.12 19.61 15.37 19.23C15.62 18.85 15.87 18.41 16.07 17.94C16.83 16.12 19.32 10.02 19.96 8.36C20.01 8.24 19.98 8.08 19.92 7.99C19.86 7.91 19.71 7.84 19.62 7.84C19.53 7.83 19.44 7.89 19.38 7.96C18.41 9.08 14.78 13.42 13.81 14.54C13.74 14.62 13.64 14.67 13.54 14.68C13.43 14.68 13.24 14.65 13.14 14.58C13.03 14.51 12.94 14.35 12.91 14.24C12.88 14.14 12.87 14.03 12.94 13.95C14.57 11.93 21.07 4.17 22.71 2.14C22.80 2.04 22.80 1.89 22.79 1.77C22.78 1.66 22.72 1.55 22.66 1.48C22.60 1.40 22.51 1.35 22.41 1.32C22.31 1.30 22.13 1.25 22.02 1.33Z" fill="var(--accent)" />
    </svg>
  );
}

interface DialogProps {
  title: string;
  // left out for one that stays until what it shows is over
  onClose?: () => void;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'small' | 'medium' | 'large';
  className?: string;
  hideTitle?: boolean;
}

// the dialogs on screen, the last one on top
const openDialogs: HTMLElement[] = [];

export function Dialog({
  title,
  onClose,
  children,
  footer,
  size = 'medium',
  className,
  hideTitle,
}: DialogProps) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const element = ref.current;
    const focusable = element?.querySelector<HTMLElement>(
      '[data-autofocus], input, button:not(.dialog-close), [tabindex="0"]',
    );
    (focusable ?? element)?.focus();
    const onKey = (event: KeyboardEvent) => {
      // a dialog open over this one, a question asked from settings, takes the keys first
      if (openDialogs[openDialogs.length - 1] !== element) return;
      // a menu or dropdown open over the dialog closes first, and a box of its own, such as a note being
      // written on a pdf shown in the dialog, takes escape for itself
      if ((event.target as HTMLElement | null)?.closest?.('.floating-layer, [data-own-escape]')) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        closeRef.current?.();
      }
      if (event.key === 'Tab' && element) {
        const items = Array.from(
          element.querySelectorAll<HTMLElement>('button, input, select, textarea, [tabindex="0"]'),
        ).filter((item) => !item.hasAttribute('disabled'));
        const first = items[0];
        const last = items[items.length - 1];
        if (!first || !last) return;
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey, true);
    if (element) openDialogs.push(element);
    const closed = dialogOpened();
    return () => {
      closed();
      if (element) openDialogs.splice(openDialogs.indexOf(element), 1);
      document.removeEventListener('keydown', onKey, true);
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);

  return createPortal(
    <div
      className="dialog-backdrop"
      onMouseDown={(event) => event.target === event.currentTarget && onClose?.()}
    >
      <div
        ref={ref}
        className={`dialog dialog-${size}${className ? ` ${className}` : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
      >
        <header className={`dialog-header${hideTitle ? ' visually-hidden' : ''}`}>
          <h2 id={titleId}>{title}</h2>
          {onClose && (
            <button
              type="button"
              className="icon-button dialog-close"
              aria-label={t('common.close')}
              onClick={onClose}
            >
              <X size={16} />
            </button>
          )}
        </header>
        <div className="dialog-body">{children}</div>
        {footer && <footer className="dialog-footer">{footer}</footer>}
      </div>
    </div>,
    document.body,
  );
}

export function Switch({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className="switch"
      disabled={disabled}
      onClick={() => onChange(!checked)}
    >
      <span />
    </button>
  );
}

export function Toasts() {
  const { toasts } = useUi();
  return (
    <div className="toasts">
      {toasts.map((entry) => (
        <div
          key={entry.id}
          className={`toast${entry.tone === 'error' ? ' is-error' : ''}`}
          role={entry.tone === 'error' ? 'alert' : 'status'}
        >
          <span>{entry.message}</span>
          {entry.action && (
            <button
              type="button"
              className="toast-action"
              onClick={() => {
                entry.action!.run();
                dismissToast(entry.id);
              }}
            >
              {entry.action.label}
            </button>
          )}
          <button
            type="button"
            className="toast-close"
            aria-label={t('common.dismiss')}
            onClick={() => dismissToast(entry.id)}
          >
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}

const formatters = new Map<string, Intl.RelativeTimeFormat>();
function getRtf(locale: string): Intl.RelativeTimeFormat | null {
  if (typeof Intl === 'undefined' || !Intl.RelativeTimeFormat) return null;
  let formatter = formatters.get(locale);
  if (!formatter) {
    formatter = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
    formatters.set(locale, formatter);
  }
  return formatter;
}

export function relativeTime(timestamp: number, now = Date.now(), localeOverride?: string): string {
  const locale = localeOverride ?? getLocale();
  const seconds = Math.round((timestamp - now) / 1000);
  const abs = Math.abs(seconds);
  if (abs < 45) return t('common.justNow');
  const rtf = getRtf(locale);
  if (!rtf) return new Date(timestamp).toLocaleString(locale);
  if (abs < 3600) return rtf.format(Math.round(seconds / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(seconds / 3600), 'hour');
  if (abs < 86400 * 7) return rtf.format(Math.round(seconds / 86400), 'day');
  return new Date(timestamp).toLocaleDateString(locale, {
    day: 'numeric',
    month: 'short',
    year: abs > 86400 * 300 ? 'numeric' : undefined,
  });
}

// the full date and time to the second, for a tooltip over a relative time like "3 days ago"
export function exactTime(timestamp: number, localeOverride?: string): string {
  return new Date(timestamp).toLocaleString(localeOverride ?? getLocale(), {
    dateStyle: 'full',
    timeStyle: 'medium',
  });
}

// long lists start short with the rest a click away, so a big vault never draws thousands of rows at once
export function useShowMore<T>(items: T[], limit: number): { shown: T[]; more: ReactNode } {
  const [count, setCount] = useState(limit);
  const rest = items.length - count;
  return {
    shown: rest > 0 ? items.slice(0, count) : items,
    more:
      rest > 0 ? (
        <button type="button" className="link-button show-more" onClick={() => setCount(count + limit * 4)}>
          {t('common.showMore', { count: Math.min(rest, limit * 4) })}
        </button>
      ) : null,
  };
}
