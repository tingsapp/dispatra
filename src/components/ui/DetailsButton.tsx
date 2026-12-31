import { ChevronRight } from 'lucide-react';

/** The row action of every list: opens the record's details, where Edit lives. Rows open on click too. */
export function DetailsButton({ name, onClick }: { name: string; onClick: () => void }) {
  return <button type="button" onClick={onClick} className="app-icon-button" title="Open details" aria-label={`Open ${name} details`}><ChevronRight className="size-4" aria-hidden="true" /></button>;
}
