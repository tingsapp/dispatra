import { Tabs, type TabItem } from '../ui/Tabs';

/** `initialActiveId` opens a tab by id, e.g. `?tab=mailbox` after a mailbox sign-in returns. */
export function PricingTabs({ tabs, initialActiveId }: { tabs: TabItem[]; initialActiveId?: string }) {
  return <Tabs label="Settings sections" items={tabs} initialActiveId={initialActiveId} />;
}
