import { useQueries } from '@tanstack/react-query';
import { operations, type Route } from '../../operations/api';
import type { Job } from '../../types';
import type { MapVehicle } from './mapLocations';

export const isActiveRoute = (route: Route) => ['PLANNED', 'IN_PROGRESS'].includes(route.status);

/** One road line per active route, from the truck through every remaining visit in planned order; hiding all its
 *  remaining orders hides it. */
export function useRouteRoadPaths(slug: string | null, routes: Route[], jobs: Job[], vehicles: MapVehicle[], active: boolean) {
  const visibleStops = new Set(jobs.flatMap(job => job.pricingInput?.stops.map(stop => stop.id) ?? []));
  const visibleRoutes = routes.filter(route => isActiveRoute(route)
    && route.stops.some(stop => stop.status !== 'COMPLETED' && visibleStops.has(stop.stop_id)));
  const queries = useQueries({ queries: visibleRoutes.map(route => {
    const vehicle = vehicles.find(row => row.id === route.vehicle_id);
    return {
      queryKey: ['operations', slug, 'route-road-path', route.id, route.version, route.generation,
        route.stops.map(stop => `${stop.stop_id}:${stop.position}:${stop.status}`).join('|'), vehicle?.source, vehicle?.lat, vehicle?.lng],
      queryFn: () => operations.routeRoadPath(slug!, route.id),
      enabled: !!slug && active, staleTime: 30_000, gcTime: 60_000,
      refetchInterval: active ? 30_000 : false as const,
      retry: false, refetchOnWindowFocus: false, refetchOnReconnect: false,
    };
  }) });
  return {
    paths: queries.flatMap((query, index) => !query.isError && query.data?.points.length
      ? [{ id: visibleRoutes[index].id, ...query.data }] : []),
    failed: queries.filter(query => query.isError).length,
  };
}
