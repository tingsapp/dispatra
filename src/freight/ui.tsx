import { APIProvider, Map as GoogleMap } from '@vis.gl/react-google-maps';
import { useEffect, useState, type ReactNode } from 'react';
import { CLEAN_MAP_STYLE } from '../components/map/mapStyle';
import { GoogleOverlayMarker } from '../components/monitor/GoogleOverlayMarker';
import { VehicleMarkerCircle } from '../components/map/VehicleMarkerCircle';
import { MapMarkerLabel } from '../components/map/MapMarkerLabel';

/** Path state for the preview pages: pushState links without a full reload. */
export function usePath() {
  const [path, setPath] = useState(() => location.pathname.replace(/\/+$/, ''));
  useEffect(() => { const sync = () => setPath(location.pathname.replace(/\/+$/, '')); addEventListener('popstate', sync); return () => removeEventListener('popstate', sync); }, []);
  const go = (href: string) => { if (href !== location.pathname) history.pushState(null, '', href); setPath(href); scrollTo(0, 0); };
  return [path, go] as const;
}

export function Table({ head, rows, label }: { head: string[]; rows: ReactNode[][]; label: string }) {
  return <div className="app-table-shell overflow-x-auto bg-white"><table aria-label={label} className="app-table w-full text-left">
    <thead><tr>{head.map(cell => <th key={cell} scope="col">{cell}</th>)}</tr></thead>
    <tbody>{rows.map((row, index) => <tr key={index}>{row.map((cell, column) => <td key={column}>{cell}</td>)}</tr>)}</tbody>
  </table></div>;
}

const TONE: Record<string, string> = { green: 'bg-emerald-50 text-emerald-700', amber: 'bg-amber-50 text-amber-700', red: 'bg-rose-50 text-rose-700', blue: 'bg-sky-50 text-sky-700', grey: 'bg-slate-100 text-slate-600' };
export function Chip({ tone = 'grey', children }: { tone?: keyof typeof TONE; children: ReactNode }) {
  return <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${TONE[tone]}`}>{children}</span>;
}

export function Tabs({ value, options, onChange, label }: { value: string; options: string[]; onChange: (value: string) => void; label: string }) {
  return <div role="group" aria-label={label} className="app-list-status flex flex-wrap gap-1">{options.map(option =>
    <button key={option} type="button" aria-pressed={value === option} onClick={() => onChange(option)} className="app-tab inline-flex items-center gap-2 whitespace-nowrap">{option}</button>)}</div>;
}

export function Row({ label, children }: { label: string; children: ReactNode }) {
  return <div className="flex items-start justify-between gap-4 border-b border-app-border py-3 text-sm last:border-0"><span className="text-app-muted">{label}</span><span className="text-right font-medium text-slate-900">{children}</span></div>;
}

export function SampleNote() {
  return <span className="pointer-events-auto rounded-full border border-app-border bg-white px-3 py-1 text-xs text-app-muted shadow-sm">Preview · sample data</span>;
}

export type MapTruck = { id: string; label: string; lat: number; lng: number; driver?: string; status?: string; meta?: string };

/** Full-bleed map of trucks with a floating panel on the left, like today's Monitor. */
export function TruckMap({ trucks, panel, label }: { trucks: MapTruck[]; panel: ReactNode; label: string }) {
  const apiKey = import.meta.env?.VITE_GOOGLE_MAPS_API_KEY?.trim();
  return <div className="absolute inset-0">
    {apiKey ? <APIProvider apiKey={apiKey} language="en" region="CA">
      <GoogleMap defaultCenter={{ lat: 43.9, lng: -78.6 }} defaultZoom={7} styles={CLEAN_MAP_STYLE} disableDefaultUI clickableIcons={false} gestureHandling="greedy" aria-label={label} className="h-full w-full">
        {trucks.map(truck => <GoogleOverlayMarker key={truck.id} position={{ lat: truck.lat, lng: truck.lng }} label={truck.label}>
          <div className="group/marker relative"><VehicleMarkerCircle driver={truck.driver ? { name: truck.driver } : undefined} /><MapMarkerLabel title={truck.label} status={truck.status} meta={truck.meta} /></div>
        </GoogleOverlayMarker>)}
      </GoogleMap>
    </APIProvider> : <div className="grid h-full place-items-center bg-slate-100 text-sm text-app-muted">Map unavailable without a Google Maps key.</div>}
    <aside aria-label="Panel" style={{ left: 'var(--workspace-content-left, 1rem)' }} className="absolute top-20 z-20 flex max-h-[calc(100%-6rem)] w-[min(380px,calc(100%-2rem))] flex-col overflow-hidden rounded-2xl border border-app-border bg-white shadow-lg">{panel}</aside>
  </div>;
}
