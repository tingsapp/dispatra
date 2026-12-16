import { openDispatcherChat } from '../chat/navigation';
import { FloatingPanel } from './ui/FloatingPanel';
import React, { useEffect, useRef, useState } from 'react';
import { companySlugForCurrentPath } from '../lib/pageRoutes';
import { MonitorNotificationPanel, useMonitorNotifications } from './monitor/MonitorNotifications';
import { MonitorActivity } from './activity/MonitorActivity';
import type { AssistantReference } from '../operations/api';
import { usePublishedHeight } from './monitor/usePublishedHeight';
import { Bell } from 'lucide-react';
import { Job } from '../types';

interface MonitorActionsProps {
  timeZone?: string;
  metrics?: React.ReactNode;
  active?: boolean;
  showActivityPopover?: boolean;
  setShowActivityPopover?: React.Dispatch<React.SetStateAction<boolean>>;
  onSelectReference?: (reference: AssistantReference) => void;
  showNotificationPopover?: boolean;
  setShowNotificationPopover?: React.Dispatch<React.SetStateAction<boolean>>;
  onSelectJob?: (jobNumber: string) => void;
  /** Intake notifications open the persistent review queue over the map. */
  onOpenEmailDrafts?: () => void;
  jobs?: Job[];
  selectedOrderId?: string | null;
  selectedDriverId?: string | null;
}

export const MonitorActions: React.FC<MonitorActionsProps> = ({
  timeZone,
  metrics,
  active = true,
  showActivityPopover: externalShowActivity,
  setShowActivityPopover: externalSetShowActivity,
  onSelectReference,
  showNotificationPopover: externalShowNotification,
  setShowNotificationPopover: externalSetShowNotification,
  onSelectJob,
  onOpenEmailDrafts,
  jobs = [],
  selectedOrderId,
  selectedDriverId
}) => {
  // Local states if not passed
  const [internalNotificationOpen, setInternalNotificationOpen] = useState(false);
  const [internalActivityOpen, setInternalActivityOpen] = useState(false);
  const activityOpen = externalShowActivity ?? internalActivityOpen;
  const setActivityOpen = externalSetShowActivity || setInternalActivityOpen;


  const isNotificationOpen = externalShowNotification !== undefined ? externalShowNotification : internalNotificationOpen;
  const setIsNotificationOpen = externalSetShowNotification || setInternalNotificationOpen;
  useEffect(() => { if (!active) setIsNotificationOpen(false); }, [active, setIsNotificationOpen]);

  const slug = companySlugForCurrentPath();
  const dock = useRef<HTMLDivElement>(null);
  usePublishedHeight(dock, '--monitor-dock-height');
  const monitorInbox = useMonitorNotifications(slug ?? '', timeZone ?? 'UTC', jobs, active);
  const unreadCount = monitorInbox.unread;

  const changeNotification = (next: boolean) => {
    setIsNotificationOpen(next);
  };

  return (
    <>
      {slug && <div ref={dock} className="monitor-assistant-dock absolute bottom-6 left-6 z-40 pointer-events-auto">
        <MonitorActivity jobs={jobs} timeZone={timeZone} key={slug} slug={slug} open={activityOpen} active={active} selectedOrderId={selectedOrderId} selectedDriverId={selectedDriverId} onSelectReference={onSelectReference} onOpenChange={next => {
          setActivityOpen(next);
          if (next) setIsNotificationOpen(false);
        }} />
      </div>}
    <div className="app-map-toolbar absolute top-5 right-6 z-30 pointer-events-auto flex items-start gap-2.5 select-none">
      {metrics}
      {/* 2. NOTIFICATION ICON BUTTON */}
      <FloatingPanel open={isNotificationOpen} onOpenChange={changeNotification} label="Notifications"
        align="end" size="rich" className="app-map-menu p-3" autoFocusSelector="input" trigger={
        <button
          aria-expanded={isNotificationOpen}
          className="app-metric app-map-icon relative shrink-0"
          title="Dispatch alerts and notifications"
          aria-label={unreadCount ? `Notifications, ${unreadCount} unread` : 'Notifications'}
        >
          <span className="relative inline-flex size-4">
            <Bell className="size-4 stroke-[2.2]" />
            {unreadCount > 0 && (
              <span aria-hidden="true" className="absolute -top-0.5 -right-0.5 size-1.5 rounded-full bg-rose-500 ring-2 ring-white" />
            )}
          </span>
        </button>
        }>
        {slug && isNotificationOpen && <MonitorNotificationPanel slug={slug} inbox={monitorInbox} onClose={() => setIsNotificationOpen(false)} onOpen={row => {
          const job = jobs.find(item => item.id === row.order_id);
          if (row.conversation_id) openDispatcherChat({ conversationId: row.conversation_id });
          else if (job) onSelectJob?.(job.jobNumber);
          else if (/^(intake|mailbox|tms)\./.test(row.kind)) onOpenEmailDrafts?.();
          setIsNotificationOpen(false);
        }} />}
      </FloatingPanel>
    </div>
    </>
  );
};
