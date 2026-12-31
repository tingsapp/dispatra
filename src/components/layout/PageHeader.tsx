import { ArrowLeft } from 'lucide-react';
import { ReactNode } from 'react';

/** Page title block. `back` puts the one "All …" link above the title, the same on every record page. */
export function PageHeader({ title, description, actions, back }: { title: string; description: string; actions?: ReactNode; back?: { label: string; onClick: () => void } }) {
  return <header className="app-page-header page-content shrink-0">
    <div className="min-w-0 flex-1 basis-56">
      {back && <button type="button" onClick={back.onClick} className="mb-3 inline-flex items-center gap-1.5 rounded-lg text-sm text-app-muted hover:text-slate-900"><ArrowLeft className="h-4 w-4" aria-hidden="true" />{back.label}</button>}
      <h1 className="app-page-title">{title}</h1>
      <p className="mt-2 text-base leading-6 text-app-muted">{description}</p>
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
  </header>;
}
