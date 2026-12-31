import { useState } from 'react';
import { OrderDetailsDialog } from './OrderDetailsDialog';
import { useCompanyWorkspaceContext, useOrderAssignment, useOrderCancellation, useOrderCompletion, useOrderNotDelivered } from './useOrderDetails';
import { companySlugForCurrentPath } from '../../lib/pageRoutes';
import { loadWorkspaceContext } from '../../lib/workspaceContext';
import { useEntityDialog } from '../entities/useEntityDialog';
import type { Driver, Job } from '../../types';
import type { Notify } from '../ui/popupFeedback';

/** The Orders list details dialog opened from the Monitor; editing continues on the Orders page. */
export function MonitorOrderDetails({ job, jobs, drivers, onClose, onEdit, onUpdateJob, onNotification }: {
  job: Job; jobs: Job[]; drivers: Driver[]; onClose: () => void; onEdit: (job: Job) => void;
  onUpdateJob?: (job: Job) => void; onNotification: Notify;
}) {
  const slug = companySlugForCurrentPath();
  const { ctx } = useCompanyWorkspaceContext(slug);
  const [localCtx] = useState(() => loadWorkspaceContext());
  const reassign = useOrderAssignment({ slug, jobs, drivers, onUpdateJob, onNotification });
  const complete = useOrderCompletion({ slug, onUpdateJob, onNotification });
  const cancel = useOrderCancellation({ slug, onUpdateJob, onNotification });
  const notDelivered = useOrderNotDelivered({ slug, onUpdateJob, onNotification });
  const pricingCtx = slug ? ctx : localCtx;
  // Escape and focus trapping, as on the Orders page.
  useEntityDialog(!!pricingCtx, onClose);
  if (!pricingCtx) return null;
  // Read the current record so a local reassignment is reflected immediately.
  const current = jobs.find(row => row.id === job.id) ?? job;
  return <OrderDetailsDialog job={current} ctx={pricingCtx} drivers={drivers} jobs={jobs} onClose={onClose} onEdit={onEdit}
    onReassign={async (row, driverId) => { await reassign(row, driverId); }}
    onComplete={async row => { const result = await complete(row); if (result && !result.updated) onClose(); }}
    onNotDelivered={async row => { const result = await notDelivered(row); if (result && !result.updated) onClose(); }}
    onCancel={async row => { const result = await cancel(row); if (result && !result.updated) onClose(); }} />;
}
