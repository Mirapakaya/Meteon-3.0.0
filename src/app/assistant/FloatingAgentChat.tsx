import { Bot, GripHorizontal, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ICON_LG, ICON_SM, ICON_STROKE } from '../components/icons';
import { useTranslation } from '../i18n';
import { desktop } from '../platform/desktop';
import { getPreferences, setPreferences, usePreferences } from '../platform/preferences';
import { openDialog } from '../ui';
import { AgentClientView } from './AgentClientView';
import { useAcpStore } from './acpStore';

export interface FloatingBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

const EDGE_MARGIN = 8;
const MIN_WIDTH = 320;
const MAX_WIDTH = 780;
const MIN_HEIGHT = 340;
const MAX_HEIGHT = 820;

export function clampFloatingBounds(bounds: FloatingBounds, vw: number, vh: number): FloatingBounds {
  const safeVw = Math.max(120, vw);
  const safeVh = Math.max(120, vh);
  const maxAllowedW = Math.max(100, safeVw - EDGE_MARGIN * 2);
  const maxAllowedH = Math.max(100, safeVh - EDGE_MARGIN * 2);
  const minW = Math.min(MIN_WIDTH, maxAllowedW);
  const minH = Math.min(MIN_HEIGHT, maxAllowedH);
  const width = Math.max(minW, Math.min(Math.min(MAX_WIDTH, maxAllowedW), bounds.width));
  const height = Math.max(minH, Math.min(Math.min(MAX_HEIGHT, maxAllowedH), bounds.height));
  const maxX = Math.max(EDGE_MARGIN, safeVw - width - EDGE_MARGIN);
  const maxY = Math.max(EDGE_MARGIN, safeVh - height - EDGE_MARGIN);
  const x = Math.max(EDGE_MARGIN, Math.min(maxX, bounds.x));
  const y = Math.max(EDGE_MARGIN, Math.min(maxY, bounds.y));
  return { x, y, width, height };
}

function viewportSize(): { vw: number; vh: number } {
  if (typeof window === 'undefined') return { vw: 1200, vh: 800 };
  return { vw: window.innerWidth, vh: window.innerHeight };
}

export function FloatingAgentChat() {
  const { t } = useTranslation();
  const prefs = usePreferences();
  const store = useAcpStore();
  const [open, setOpen] = useState(false);
  const [viewport, setViewport] = useState(viewportSize);

  useEffect(() => {
    const onResize = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      setViewport({ vw, vh });
      const saved = getPreferences().acpFloatingBounds;
      if (!saved) return;
      const clamped = clampFloatingBounds(saved, vw, vh);
      if (
        clamped.x !== saved.x ||
        clamped.y !== saved.y ||
        clamped.width !== saved.width ||
        clamped.height !== saved.height
      ) {
        setPreferences({ acpFloatingBounds: clamped });
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  if (!prefs.acpFloatingEnabled || !desktop?.acp) return null;

  const waiting = store.sessions.some((s) => s.status === 'waiting-permission');
  const rawBounds: FloatingBounds = prefs.acpFloatingBounds ?? {
    x: Math.max(24, viewport.vw - 440),
    y: Math.max(24, viewport.vh - 560),
    width: 400,
    height: 520,
  };
  const bounds = clampFloatingBounds(rawBounds, viewport.vw, viewport.vh);

  const startDrag = (event: React.PointerEvent) => {
    if ((event.target as HTMLElement).closest('button, select, input')) return;
    event.preventDefault();
    const startX = event.clientX;
    const startY = event.clientY;
    const base = clampFloatingBounds(
      getPreferences().acpFloatingBounds ?? bounds,
      window.innerWidth,
      window.innerHeight,
    );
    const onMove = (move: PointerEvent) => {
      setPreferences({
        acpFloatingBounds: clampFloatingBounds(
          {
            ...base,
            x: base.x + move.clientX - startX,
            y: base.y + move.clientY - startY,
          },
          window.innerWidth,
          window.innerHeight,
        ),
      });
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const startResize = (event: React.PointerEvent) => {
    event.preventDefault();
    event.stopPropagation();
    const startX = event.clientX;
    const startY = event.clientY;
    const base = clampFloatingBounds(
      getPreferences().acpFloatingBounds ?? bounds,
      window.innerWidth,
      window.innerHeight,
    );
    const onMove = (move: PointerEvent) => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const maxW = Math.max(100, Math.min(MAX_WIDTH, vw - base.x - EDGE_MARGIN));
      const maxH = Math.max(100, Math.min(MAX_HEIGHT, vh - base.y - EDGE_MARGIN));
      const minW = Math.min(MIN_WIDTH, maxW);
      const minH = Math.min(MIN_HEIGHT, maxH);
      const nextWidth = Math.max(minW, Math.min(maxW, base.width + move.clientX - startX));
      const nextHeight = Math.max(minH, Math.min(maxH, base.height + move.clientY - startY));
      setPreferences({
        acpFloatingBounds: clampFloatingBounds(
          {
            ...base,
            width: nextWidth,
            height: nextHeight,
          },
          vw,
          vh,
        ),
      });
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <>
      <button
        type="button"
        className="acp-floating-fab"
        title={t('acp.toggleFloating')}
        aria-label={t('acp.toggleFloating')}
        onClick={() => setOpen(!open)}
      >
        {prefs.acpFloatingButtonImage.trim() ? (
          <img src={prefs.acpFloatingButtonImage.trim()} alt="" className="acp-floating-fab-img" />
        ) : (
          <Bot size={ICON_LG} strokeWidth={ICON_STROKE} />
        )}
        {waiting && <span className="acp-badge-dot" />}
      </button>

      {open && (
        <section
          className="acp-floating-window"
          aria-label={t('acp.floatingWindowAria')}
          style={{
            insetInlineStart: bounds.x,
            top: bounds.y,
            width: bounds.width,
            height: bounds.height,
          }}
        >
          <div className="acp-floating-drag" onPointerDown={startDrag}>
            <GripHorizontal size={ICON_SM} strokeWidth={ICON_STROKE} />
            <span>{t('acp.tabTitle')}</span>
            <button
              type="button"
              className="icon-button small"
              aria-label={t('acp.closeFloating')}
              onClick={() => setOpen(false)}
            >
              <X size={ICON_SM} strokeWidth={ICON_STROKE} />
            </button>
          </div>
          <div className="acp-floating-body">
            <AgentClientView
              origin="floating"
              compact
              onOpenSessionManager={() => openDialog({ kind: 'sessionManager' })}
              onOpenSettings={() => openDialog({ kind: 'settings', section: 'assistant' })}
            />
          </div>
          <div
            className="acp-floating-resize"
            role="separator"
            aria-label={t('acp.resizeFloating')}
            onPointerDown={startResize}
          />
        </section>
      )}
    </>
  );
}
