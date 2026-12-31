import { Button, Notice } from '../ui';
import { StatusBadge as SharedStatusBadge } from '../../components/ui/StatusBadge';

type QueryLike = { isPending: boolean; isError: boolean; isRefetchError: boolean; isFetching: boolean; error: unknown; refetch: () => unknown };

/** Loading, first-load error, and stale-data states shared by the owner pages. */
export function QueryState({ query, loading }: { query: QueryLike; loading: string }) {
  if (query.isPending && !query.isError) return <p role="status" className="text-sm text-app-muted">{loading}</p>;
  if (query.isRefetchError) return <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-app-warning-soft p-3 text-sm text-app-warning">
    <span>Showing previously loaded data. The latest refresh failed: {query.error instanceof Error ? query.error.message : 'unknown error'}</span>
    <Button size="sm" variant="outline" disabled={query.isFetching} onClick={() => query.refetch()}>Retry</Button>
  </div>;
  if (query.isError) return <div className="space-y-3"><Notice error={query.error} /><Button variant="outline" onClick={() => query.refetch()}>Try again</Button></div>;
  return null;
}

export function StatusBadge({ active, activeLabel = 'Active', inactiveLabel }: { active: boolean; activeLabel?: string; inactiveLabel: string }) {
  return <SharedStatusBadge dot tone={active ? 'success' : 'neutral'}>{active ? activeLabel : inactiveLabel}</SharedStatusBadge>;
}
