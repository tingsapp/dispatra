import React, { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, X } from 'lucide-react';
import { cn } from '../../lib/utils';
import { FeedbackMessage } from './FeedbackMessage';
import type { FeedbackTone } from './popupFeedback';

/**
 * Shared modal shell so every popup has the same surface, widths, spacing and controls.
 * Pages keep their own state and focus handling (`useEntityDialog` reads `data-entity-dialog`).
 * Sizes: `form` = single-column forms, `md` = record details, `lg` = monitor dossiers, `xl` = two-column editors.
 */
const SIZE = { form: 'app-form-dialog', md: 'max-w-2xl', lg: 'max-w-3xl', xl: 'max-w-6xl' } as const;
const PAGE_SIZE = { form: 'max-w-3xl', md: 'max-w-3xl', lg: 'max-w-4xl', xl: 'max-w-6xl' } as const;

/**
 * Where modal dialogs open as pages. Outside the Monitor the workspace provides its content area here, and every
 * modal (forms and details) fills that area like a page: a Back link instead of the X, the page title, and the
 * actions in a bar at the bottom. The Monitor provides nothing, so its dialogs stay popups over the map.
 */
export const DialogPageHost = createContext<HTMLElement | null>(null);
const InPage = createContext(false);

/** Icon-only dismissal shared by modal and rich-popup headers. */
export const DialogCloseButton = React.forwardRef<HTMLButtonElement, Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & { label?: string }>(
  function DialogCloseButton({ label = 'Close dialog', className, ...props }, ref) {
    return <button {...props} ref={ref} type="button" aria-label={label} className={cn('app-dialog-close shrink-0', className)}><X className="w-5 h-5" aria-hidden="true" /></button>;
  },
);

export function Dialog({ onClose, size = 'md', children, className, entity = true, modal = true, label, anchor, zIndex = 'z-50' }: {
  onClose: () => void; size?: keyof typeof SIZE; children: React.ReactNode; className?: string; entity?: boolean; modal?: boolean; label?: string; anchor?: HTMLElement | null; zIndex?: string;
}) {
  const surface = useRef<HTMLDivElement>(null);
  const [message, setMessage] = useState('');
  const [messageTone, setMessageTone] = useState<FeedbackTone>('info');
  const [anchorStyle, setAnchorStyle] = useState<React.CSSProperties>();
  useLayoutEffect(() => {
    if (!anchor || modal) { setAnchorStyle(undefined); return; }
    const update = () => {
      const rect = anchor.getBoundingClientRect();
      const panel = surface.current;
      if (!panel) return;
      const width = panel.offsetWidth, height = panel.offsetHeight;
      const right = rect.right + 12;
      const left = right + width <= window.innerWidth - 12 ? right : rect.left - width - 12;
      setAnchorStyle({ position: 'fixed', left: Math.max(12, Math.min(left, window.innerWidth - width - 12)), top: Math.max(12, Math.min(rect.top, window.innerHeight - height - 12)) });
    };
    update();
    const observer = new ResizeObserver(update);
    if (surface.current) observer.observe(surface.current);
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => { observer.disconnect(); window.removeEventListener('resize', update); window.removeEventListener('scroll', update, true); };
  }, [anchor, modal]);
  const host = useContext(DialogPageHost);
  const asPage = !!host && modal && !anchor;
  useEffect(() => {
    const panel = surface.current;
    const receive = (event: Event) => { const detail = (event as CustomEvent<{ message: string; tone: FeedbackTone }>).detail; setMessage(detail.message); setMessageTone(detail.tone); };
    panel?.addEventListener('popup-feedback', receive);
    return () => panel?.removeEventListener('popup-feedback', receive);
  }, []);
  if (asPage) return createPortal(<InPage.Provider value>
    <div {...(entity ? { 'data-entity-dialog': true } : {})} data-dialog-page className="app-dialog-page">
      <div ref={surface} aria-label={label} data-popup-feedback className={cn('app-dialog-page-surface page-content', className)}>
        <div className={cn('app-dialog-page-column app-list-page', PAGE_SIZE[size])}>
          {children}
          {message && <FeedbackMessage message={message} tone={messageTone} onDismiss={() => setMessage('')} className="mb-3 shrink-0" />}
        </div>
      </div>
    </div>
  </InPage.Provider>, host);
  return <div {...(entity ? { 'data-entity-dialog': true } : {})} className={cn('fixed inset-0 flex items-center justify-center p-4 animate-in fade-in duration-150', modal ? 'app-dialog-backdrop' : 'pointer-events-none', zIndex)} onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div ref={surface} style={anchorStyle} role={!modal ? "dialog" : undefined} aria-label={label} aria-modal={!modal ? false : undefined} data-popup-feedback className={cn('app-dialog-surface pointer-events-auto w-full max-h-[90vh] flex flex-col overflow-hidden animate-in zoom-in-95 fade-in duration-150', SIZE[size], className)} onMouseDown={e => e.stopPropagation()}>
      {children}
      {message && <FeedbackMessage message={message} tone={messageTone} onDismiss={() => setMessage('')} className="mx-4 mb-3 shrink-0" />}
    </div>
  </div>;
}

export function DialogHeader({ title, description, onClose, leading, children, closeLabel = 'Close dialog', closeDisabled = false, backLabel = 'Back' }: {
  title: React.ReactNode; description?: React.ReactNode; onClose: () => void; leading?: React.ReactNode; children?: React.ReactNode; closeLabel?: string; closeDisabled?: boolean; backLabel?: string;
}) {
  if (useContext(InPage)) return <div className="app-dialog-page-header">
    <button type="button" onClick={onClose} disabled={closeDisabled} className="app-dialog-page-back"><ArrowLeft className="h-4 w-4" aria-hidden="true" />{backLabel}</button>
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="flex min-w-0 items-center gap-3">
        {leading}
        <div className="min-w-0">
          <h1 className="app-page-title flex flex-wrap items-center gap-2">{title}</h1>
          {description && <p className="mt-2 text-base leading-6 text-app-muted">{description}</p>}
        </div>
      </div>
      {children && <div className="flex shrink-0 items-center gap-2">{children}</div>}
    </div>
  </div>;
  return <div className="app-dialog-header">
    <div className="flex min-w-0 items-center gap-3">
      {leading}
      <div className="min-w-0">
        <h3 className="flex flex-wrap items-center gap-2 text-slate-900">{title}</h3>
        {description && <p className="mt-0.5 text-xs text-slate-500">{description}</p>}
      </div>
    </div>
    <div className="flex shrink-0 items-center gap-2">{children}<DialogCloseButton onClick={onClose} disabled={closeDisabled} label={closeLabel} /></div>
  </div>;
}

export function DialogBody({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn(useContext(InPage) ? 'app-dialog-page-body' : 'app-dialog-body', className)}>{children}</div>;
}

export function DialogFooter({ children, note, className }: { children: React.ReactNode; note?: React.ReactNode; className?: string }) {
  return <div className={cn(useContext(InPage) ? 'app-dialog-page-footer' : 'app-dialog-footer', className)}>{note && <span className="mr-auto text-xs text-slate-500">{note}</span>}{children}</div>;
}
