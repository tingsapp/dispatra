import { Switch } from '../ui/Switch';
import { cardClass } from './BillingFields';

/** Spread work: suggestions and auto dispatch give an order to a driver with no open orders before a busy one. */
export function DispatchSettings({ spreadWork, onChange }: { spreadWork: boolean; onChange: (spread_work: boolean) => void }) {
  return <section className={`${cardClass} app-panel-plain`} aria-labelledby="dispatch-settings-heading">
    <h2 id="dispatch-settings-heading" className="app-section-title text-slate-900">Dispatch</h2>
    <div className="mt-3 flex items-start justify-between gap-4">
      <div>
        <p id="spread-work-label" className="text-sm font-medium text-slate-800">Spread work</p>
        <p id="spread-work-hint" className="text-xs text-slate-500 mt-0.5">Give each order to a driver with no open orders before adding it to a busy driver’s route. On-time delivery and zones still come first.</p>
      </div>
      <Switch className="shrink-0" checked={spreadWork} aria-labelledby="spread-work-label" aria-describedby="spread-work-hint" onCheckedChange={onChange} />
    </div>
  </section>;
}
