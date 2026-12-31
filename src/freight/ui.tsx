import type React from 'react';
import type { ReactNode } from 'react';
import { StatusBadge, type StatusTone } from '../components/ui/StatusBadge';

/** A list table. With `onOpen`, clicking a row (not a link or button in it) opens that record. */
export function Table({ head, rows, label, onOpen }: { head: string[]; rows: ReactNode[][]; label: string; onOpen?: (index: number) => void }) {
  const open = onOpen && ((index: number) => (event: React.MouseEvent) => { if (!(event.target as HTMLElement).closest('a, button, input, select, label')) onOpen(index); });
  return <div className="app-table-shell overflow-x-auto bg-white"><table aria-label={label} className="app-table w-full text-left">
    <thead><tr>{head.map(cell => <th key={cell} scope="col">{cell}</th>)}</tr></thead>
    <tbody>{rows.map((row, index) => <tr key={index} onClick={open?.(index)} className={open ? 'cursor-pointer hover:bg-slate-50/80' : undefined}>{row.map((cell, column) => <td key={column} data-label={column > 0 ? head[column] : undefined}>{cell}</td>)}</tr>)}</tbody>
  </table></div>;
}

/** Freight colour names onto the shared status tones, so freight and dispatch chips look the same. */
const TONE = { green: 'success', amber: 'warning', red: 'danger', blue: 'info', grey: 'neutral' } as const satisfies Record<string, StatusTone>;
export function Chip({ tone = 'grey', children }: { tone?: keyof typeof TONE; children: ReactNode }) {
  return <StatusBadge tone={TONE[tone]}>{children}</StatusBadge>;
}

export function Tabs({ value, options, onChange, label }: { value: string; options: string[]; onChange: (value: string) => void; label: string }) {
  return <div role="group" aria-label={label} className="app-list-status flex flex-wrap gap-1">{options.map(option =>
    <button key={option} type="button" aria-pressed={value === option} onClick={() => onChange(option)} className="app-tab inline-flex items-center gap-2 whitespace-nowrap">{option}</button>)}</div>;
}

export function Row({ label, children }: { label: string; children: ReactNode }) {
  return <div className="flex items-start justify-between gap-4 py-2 text-sm"><span className="shrink-0 whitespace-nowrap text-app-muted">{label}</span><span className="min-w-0 text-right font-medium text-slate-900 [overflow-wrap:anywhere]">{children}</span></div>;
}
