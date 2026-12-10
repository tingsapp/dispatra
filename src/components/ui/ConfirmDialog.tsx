import { useEffect, useId, useRef, useState } from 'react';
import { Button } from './button';
import { DialogCloseButton } from './Dialog';

export interface ConfirmOptions {
  title: string;
  message: string;
  /** Short lines listed under the message, such as the open issues an action closes. */
  items?: string[];
  /** null hides the action for an informational notice. */
  confirmLabel?: string | null;
  /** null uses the header X as the sole dismissal control. */
  cancelLabel?: string | null;
  /** `danger` styles the confirm button red for destructive actions. */
  tone?: 'default' | 'danger';
}
interface Request { options: ConfirmOptions; resolve: (ok: boolean) => void; returnFocus: HTMLElement | null }

let host: ((request: Request | null) => void) | null = null;

/** Ask the user to confirm. Resolves true on confirm, false on cancel/Escape. Falls back to the browser dialog when no host is mounted. */
export function confirmDialog(options: ConfirmOptions): Promise<boolean> {
  if (!host) return Promise.resolve(window.confirm([options.message, ...(options.items ?? []).map(item => `• ${item}`)].join('\n')));
  const returnFocus = document.activeElement as HTMLElement | null;
  return new Promise(resolve => host!({ options, resolve, returnFocus }));
}

/** Mount once near the app root. Renders the pending confirmation as an accessible alert dialog. */
export function ConfirmDialogHost() {
  const [request, setRequest] = useState<Request | null>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const id = useId();
  useEffect(() => { host = setRequest; return () => { host = null; }; }, []);
  useEffect(() => {
    if (!request) return;
    const previous = request.returnFocus;
    (cancelRef.current ?? closeRef.current)?.focus();
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); settle(false); }
      if (event.key === 'Tab') {
        const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-confirm-dialog] button:not([disabled])'));
        const first = buttons[0], last = buttons[buttons.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    };
    document.addEventListener('keydown', keydown);
    return () => {
      document.removeEventListener('keydown', keydown);
      if (previous?.isConnected && !previous.matches(':disabled')) { previous.focus(); return; }
      // Let the caller release its pending button before returning keyboard focus.
      window.requestAnimationFrame(() => {
        if (previous?.isConnected && document.activeElement === document.body) previous.focus();
      });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request]);
  if (!request) return null;
  const { options } = request;
  const danger = options.tone === 'danger';
  const settle = (ok: boolean) => { request.resolve(ok); setRequest(null); };
  return <div data-confirm-layer className="app-dialog-backdrop fixed inset-0 z-[180] flex items-center justify-center p-4 animate-in fade-in duration-150" onMouseDown={event => { if (event.target === event.currentTarget) settle(false); }}>
    <div data-confirm-dialog role="alertdialog" aria-modal="true" aria-labelledby={`${id}-title`} aria-describedby={`${id}-message`} className="app-dialog-surface w-full max-w-md p-6 animate-in zoom-in-95 fade-in duration-150">
      <div className="flex items-start justify-between gap-4">
        <h2 id={`${id}-title`} className="min-w-0 text-slate-900">{options.title}</h2>
        <DialogCloseButton ref={closeRef} onClick={() => settle(false)} />
      </div>
      <div id={`${id}-message`} className="mt-2 text-sm leading-6 text-slate-600">
        <p>{options.message}</p>
        {!!options.items?.length && <ul className="mt-3 space-y-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-amber-900">
          {options.items.map((item, index) => <li key={index} className="flex gap-2"><span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />{item}</li>)}
        </ul>}
      </div>
      {(options.cancelLabel !== null || options.confirmLabel !== null) && <div data-popup-actions className="mt-6 flex flex-wrap justify-end gap-2">
        {options.cancelLabel !== null && <Button ref={cancelRef} type="button" variant="outline" onClick={() => settle(false)}>{options.cancelLabel ?? 'Cancel'}</Button>}
        {options.confirmLabel !== null && <Button type="button" variant={danger ? 'destructive' : 'default'} onClick={() => settle(true)}>{options.confirmLabel ?? 'Confirm'}</Button>}
      </div>}
    </div>
  </div>;
}
