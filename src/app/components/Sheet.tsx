import type { ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';

export interface SheetProps {
  open: boolean;
  label: string;
  onClose: () => void;
  children: ReactNode;
  className?: string;
}

export function shouldDismissDrag(deltaY: number, velocity = 0): boolean {
  return deltaY > 96 || (deltaY > 40 && velocity > 0.45);
}

/**
 * Reusable overlay: centered modal on tablet/desktop, draggable bottom sheet on phone (<700px).
 * Dismisses when dragged past threshold, scrim clicked, or Escape pressed.
 */
export function Sheet({ open, label, onClose, children, className }: SheetProps) {
  const [dragY, setDragY] = useState(0);
  const startY = useRef<number | null>(null);
  const startT = useRef<number>(0);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const onHandleDown = (event: React.PointerEvent<HTMLDivElement>) => {
    startY.current = event.clientY;
    startT.current = event.timeStamp;
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onHandleMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (startY.current === null) return;
    const delta = Math.max(0, event.clientY - startY.current);
    setDragY(delta);
  };

  const onHandleEnd = (event: React.PointerEvent<HTMLDivElement>) => {
    if (startY.current === null) return;
    const delta = Math.max(0, event.clientY - startY.current);
    const elapsed = Math.max(1, event.timeStamp - startT.current);
    const velocity = delta / elapsed;
    startY.current = null;
    setDragY(0);
    if (shouldDismissDrag(delta, velocity)) onClose();
  };

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div
        className={`sheet-surface${className ? ` ${className}` : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        style={dragY > 0 ? { transform: `translateY(${dragY}px)`, transition: 'none' } : undefined}
        onClick={(event) => event.stopPropagation()}
      >
        <div
          className="sheet-handle-zone"
          aria-hidden="true"
          onPointerDown={onHandleDown}
          onPointerMove={onHandleMove}
          onPointerUp={onHandleEnd}
          onPointerCancel={onHandleEnd}
        >
          <span className="sheet-handle" />
        </div>
        {children}
      </div>
    </div>
  );
}
