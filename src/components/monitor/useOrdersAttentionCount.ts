import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { operations } from '../../operations/api';

/** Global unresolved load work and each load's reasons; independent of the Monitor's current-day display. */
export function useOrdersAttentionCount(slug: string | null) {
  const orders = useQuery({queryKey:['operations',slug,'order-attention'],queryFn:()=>operations.orderAttention(slug!),enabled:!!slug,refetchInterval:30_000});
  const attention = useMemo(() => new Map((orders.data ?? []).map(row => [row.order_id, row.reasons])), [orders.data]);
  return {count:orders.data?.length??0,capped:false,attention};
}
