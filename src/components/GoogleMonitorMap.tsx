import { GoogleRoundedRoute } from './map/GoogleRoundedRoute';
import { APIProvider, Map, useMap } from '@vis.gl/react-google-maps';
import { DriverAvatar } from './DriverAvatar';
import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { useQueries } from '@tanstack/react-query';
import { operations, type Route } from '../operations/api';
import { isActiveRoute, useRouteRoadPaths } from './monitor/useRouteRoadPaths';
import { companySlugForCurrentPath } from '../lib/pageRoutes';
import type { Driver, Job, MapLayerConfig } from '../types';
import { GoogleOverlayMarker } from './monitor/GoogleOverlayMarker';
import { GoogleOrderMarkers } from './monitor/GoogleOrderMarkers';
import { GoogleVehicleMarkers } from './monitor/GoogleVehicleMarkers';
import { MONITOR_MAP_BACKGROUND, monitorMapRendering } from './map/mapStyle';
import { locatedOrderStops, stackCoincidentMarkers, stackSpacing, type MapVehicle } from './monitor/mapLocations';
import { MONITOR_CAMERA } from './monitor/mapScene';
import { isActiveMonitorOrder } from './monitor/orderVisibility';
import { fitMonitorPoints as fitPoints, useMonitorMapCamera } from './monitor/useMonitorMapCamera';
export { VANCOUVER_CENTER_LNG_LAT } from './monitor/mapScene';

interface MarkerScreenPositions {
  driver?: { x: number; y: number } | null;
  job?: { x: number; y: number } | null;
}

export interface MapController {
  flyTo: (options: { center: [number, number]; zoom?: number; duration?: number; pitch?: number; bearing?: number; essential?: boolean }) => void;
  zoomIn: (options?: { duration?: number }) => void;
  zoomOut: (options?: { duration?: number }) => void;
  resize: () => void;
  project: (coords: [number, number]) => { x: number; y: number };
  /** Fit the view to [lng, lat] points (e.g. one order's stops); a single point is centred at street zoom. */
  fitPoints: (points: [number, number][]) => void;
  /** Fit the view to visible open orders' stops and every located driver. */
  fitAll: () => void;
}

interface GoogleMonitorMapProps {
  active?: boolean;
  drivers?: Driver[];
  jobs?: Job[];
  vehicles?: MapVehicle[];
  routes?: Route[];
  /** Company time zone for route stop times. */
  timeZone?: string;
  onOpenVehicle?: (id: string) => void;
  focusVehicle?: { id: string; key: number } | null;
  selectedDriverId?: string | null;
  selectedJobId?: string | null;
  onSelectDriver: (id: string, markerPosition?: [number, number]) => void;
  onSelectJob: (id: string, markerPosition?: [number, number]) => void;
  onMapClick?: () => void;
  layerConfig: MapLayerConfig;
  onPositionsUpdate?: (positions: MarkerScreenPositions) => void;
  onUpdatePositions?: (positions: MarkerScreenPositions) => void;
  mapInstanceRef?: React.MutableRefObject<MapController | null>;
  mapRef?: React.MutableRefObject<MapController | null>;
}

function GoogleTraffic({ enabled }: { enabled: boolean }) {
  const map = useMap();
  useEffect(() => {
    if (!map || !enabled) return;
    const layer = new google.maps.TrafficLayer({ map });
    return () => layer.setMap(null);
  }, [map, enabled]);
  return null;
}

export function MonitorMapContent(props: GoogleMonitorMapProps) {
  const map = useMap();
  const projection = useRef<google.maps.MapCanvasProjection | null>(null);
  const frame = useRef<number | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;
  const allPointsRef = useRef<[number, number][]>([]);
  const [zoom, setZoom] = useState<number>(MONITOR_CAMERA.zoom);
  useEffect(() => {
    if (!map) return;
    const sync = () => setZoom(map.getZoom() ?? MONITOR_CAMERA.zoom);
    sync();
    const listener = map.addListener('zoom_changed', sync);
    return () => listener.remove();
  }, [map]);

  const project = useCallback((coords: [number, number]) => {
    const pixel = projection.current?.fromLatLngToContainerPixel(new google.maps.LatLng(coords[1], coords[0]));
    return pixel ? { x: pixel.x, y: pixel.y } : { x: 0, y: 0 };
  }, []);

  const updatePositions = useCallback(() => {
    if (frame.current !== null) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = null;
      if (!projection.current) return;
      const current = propsRef.current;
      const jobs = current.jobs ?? [];
      const drivers = current.drivers ?? [];
      const selectedDriver = drivers.find(driver => driver.id === current.selectedDriverId);
      const selectedJob = jobs.find(job => job.jobNumber === current.selectedJobId);
      const positions: MarkerScreenPositions = {
        driver: selectedDriver && Number.isFinite(selectedDriver.lng) && Number.isFinite(selectedDriver.lat) ? project([selectedDriver.lng, selectedDriver.lat]) : null,
        job: selectedJob && Number.isFinite(selectedJob.lng) && Number.isFinite(selectedJob.lat) ? project([selectedJob.lng, selectedJob.lat]) : null
      };
      (current.onPositionsUpdate ?? current.onUpdatePositions)?.(positions);
    });
  }, [project]);

  useEffect(() => {
    if (!map) return;
    class ProjectionOverlay extends google.maps.OverlayView {
      onAdd() {}
      draw() { projection.current = this.getProjection(); updatePositions(); }
      onRemove() { projection.current = null; }
    }
    const overlay = new ProjectionOverlay();
    overlay.setMap(map);
    const listener = map.addListener('bounds_changed', updatePositions);
    const idleListener = map.addListener('idle', updatePositions);
    const controller: MapController = {
      flyTo: ({ center, zoom, pitch, bearing }) => {
        map.panTo({ lat: center[1], lng: center[0] });
        if (zoom !== undefined) map.setZoom(zoom);
        if (pitch !== undefined) map.setTilt(pitch);
        if (bearing !== undefined) map.setHeading(bearing);
      },
      zoomIn: () => map.setZoom((map.getZoom() ?? MONITOR_CAMERA.zoom) + 1),
      zoomOut: () => map.setZoom((map.getZoom() ?? MONITOR_CAMERA.zoom) - 1),
      resize: () => google.maps.event.trigger(map, 'resize'),
      project,
      fitPoints: points => fitPoints(map, points),
      fitAll: () => fitPoints(map, allPointsRef.current)
    };
    if (props.mapRef) props.mapRef.current = controller;
    if (props.mapInstanceRef) props.mapInstanceRef.current = controller;
    updatePositions();
    return () => {
      listener.remove();
      idleListener.remove();
      overlay.setMap(null);
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      frame.current = null;
      if (props.mapRef?.current === controller) props.mapRef.current = null;
      if (props.mapInstanceRef?.current === controller) props.mapInstanceRef.current = null;
    };
  }, [map, project, updatePositions, props.mapRef, props.mapInstanceRef]);

  useEffect(() => { updatePositions(); }, [props.selectedDriverId, props.selectedJobId, props.jobs, props.drivers, updatePositions]);

  // A missing final coordinate must not hide valid pickups or intermediate visits.
  const spacing = stackSpacing(zoom);
  const { rows: visibleJobs, vehicles: stackedVehicles } = stackCoincidentMarkers((props.jobs ?? [])
    .filter(isActiveMonitorOrder).map(job => ({ job, stops: locatedOrderStops(job) }))
    .filter(({ stops }) => stops.length > 0), props.vehicles ?? [], spacing.step, spacing.rowGap);
  // Provider road geometry is an overlay; the Google map and GPS markers stay in place. An Order on an active Route is
  // drawn as part of its Route's one line in stop order (shown on vehicle hover); every Order also has its own
  // pickup-to-drop-off line, shown on stop hover. Orders on a Route fetch theirs only once a stop is first hovered.
  const slug = companySlugForCurrentPath();
  const routed = new Set((props.routes ?? []).filter(isActiveRoute).map(route => route.id));
  const onRoute = (job: Job) => !!job.routeId && routed.has(job.routeId);
  const [requestedPaths, setRequestedPaths] = useState<string[]>([]);
  const pathQueries = useQueries({ queries: visibleJobs.map(({ job, stops }) => ({
    queryKey: ['operations', slug, 'road-path', job.id, job.version, stops.map(stop => `${stop.lat},${stop.lng}`).join('|')],
    queryFn: () => operations.orderRoadPath(slug!, job.id),
    enabled: !!slug && stops.length > 1 && props.active !== false && (!onRoute(job) || requestedPaths.includes(job.id)), staleTime: 120_000, gcTime: 180_000,
    retry: false, refetchOnWindowFocus: false, refetchOnReconnect: false,
  })) });
  const roadPaths: Record<string, google.maps.LatLngLiteral[]> = Object.fromEntries(visibleJobs.flatMap(({ job }, index) => {
    const points = !onRoute(job) || requestedPaths.includes(job.id) ? pathQueries[index]?.data?.points : undefined;
    return points ? [[job.id, points.map(([lat, lng]) => ({ lat, lng }))]] : [];
  }));
  const ownLineQueries = pathQueries.filter((_, index) => !onRoute(visibleJobs[index].job));
  const routeLines = useRouteRoadPaths(slug, props.routes ?? [], visibleJobs.map(({ job }) => job), props.vehicles ?? [], props.active !== false);
  const [hoveredRoutes, setHoveredRoutes] = useState<string[]>([]);
  const [focusedRoutes, setFocusedRoutes] = useState<string[]>([]);
  const hasPreview = ownLineQueries.some(query => query.data?.preview && query.data.points.length > 1);
  const failedPaths = ownLineQueries.filter(query => query.isError).length;
  const locatedDrivers = (props.vehicles === undefined ? props.drivers ?? [] : [])
    .filter(driver => Number.isFinite(driver.lat) && Number.isFinite(driver.lng));
  const allPoints: [number, number][] = [
    ...visibleJobs.flatMap(({ job, stops }) => stops.length ? stops.map(stop => [stop.lng, stop.lat] as [number, number]) : [[job.lng, job.lat] as [number, number]]),
    ...visibleJobs.filter(({ job }) => !onRoute(job)).flatMap(({ job }) => (roadPaths[job.id] ?? []).map(({ lng, lat }) => [lng, lat] as [number, number])),
    ...routeLines.paths.flatMap(path => path.points.map(([lat, lng]) => [lng, lat] as [number, number])),
    ...locatedDrivers.map(driver => [driver.lng, driver.lat] as [number, number]),
    ...(props.vehicles ?? []).map(vehicle => [vehicle.lng, vehicle.lat] as [number, number]),
  ];
  allPointsRef.current = allPoints;
  useMonitorMapCamera(map, allPoints, [
    ...visibleJobs.map(({ job }) => `order:${job.id}`), ...locatedDrivers.map(driver => `driver:${driver.id}`),
    ...(props.vehicles ?? []).map(vehicle => `vehicle:${vehicle.id}`),
  ], props.active !== false);

  // Lines stay hidden until a marker is hovered or a vehicle is open: a vehicle shows its Routes' lines, a stop its Order's own line.
  const routeShown = (group: string) => ({ hidden: true, highlighted: hoveredRoutes.includes(group) || focusedRoutes.includes(group) });

  return <>
    <GoogleTraffic enabled={props.active !== false && props.layerConfig.traffic} />
    <GoogleVehicleMarkers vehicles={stackedVehicles} onOpenVehicle={props.onOpenVehicle} routes={props.routes} jobs={props.jobs} timeZone={props.timeZone}
      onSelectJob={jobNumber => props.onSelectJob(jobNumber)} onFocusRoutes={setFocusedRoutes} onHoverRoutes={setHoveredRoutes} focusVehicle={props.focusVehicle} />
    {(hasPreview || failedPaths > 0 || routeLines.failed > 0) &&
      <div className="absolute bottom-8 right-16 z-10 max-w-[calc(100%-5rem)] rounded bg-white/95 px-2 py-1 text-[10px] text-slate-600" aria-label="Route information">
        {hasPreview && <div>Road preview · no vehicle assigned</div>}
        {failedPaths > 0 && <div role="status">Route unavailable for {failedPaths} {failedPaths === 1 ? 'order' : 'orders'}</div>}
        {routeLines.failed > 0 && <div role="status">Road line unavailable for {routeLines.failed} {routeLines.failed === 1 ? 'route' : 'routes'}</div>}
      </div>}
    {routeLines.paths.map(path => <GoogleRoundedRoute key={path.id} id={`route-${path.id}`} points={path.points} selected={true}
      {...routeShown(path.id)} />)}
    {visibleJobs.map(({ job, stops }) => {
      const path = roadPaths[job.id];
      return <Fragment key={job.id}>
        {path && path.length > 1 && <GoogleRoundedRoute id={job.id} points={path.map(point => [point.lat, point.lng])} selected={true}
          {...routeShown(`order:${job.id}`)} />}
        <GoogleOrderMarkers job={job} stops={stops} onSelect={props.onSelectJob} onHoverChange={hovered => {
          if (hovered) setRequestedPaths(current => current.includes(job.id) ? current : [...current, job.id]);
          setHoveredRoutes(hovered ? [`order:${job.id}`] : []);
        }} />
      </Fragment>;
    })}
    {locatedDrivers.map(driver => {
      const available = driver.status === 'available';
      const label = `Driver ${driver.driverNumber ?? driver.name}, ${driver.name}`;
      return <GoogleOverlayMarker key={driver.id} position={{ lat: driver.lat, lng: driver.lng }} label={label}
        onSelect={() => props.onSelectDriver(driver.id, [driver.lng, driver.lat])}>
        <div className="flex items-center gap-2 bg-white rounded-full px-2.5 py-1 shadow-lg border border-slate-200/90 hover:border-emerald-300 transition-all whitespace-nowrap">
          <DriverAvatar name={driver.name} avatar={driver.avatar} alt="" className={`size-6 shrink-0 rounded-full object-cover text-[11px] ring-2 ${available ? 'ring-emerald-500' : driver.status === 'offline' ? 'ring-slate-400' : 'ring-neutral-900'}`} />
          <div className="pr-1 leading-none"><div className="text-xs font-bold text-slate-800">{driver.driverNumber ?? driver.id} • {driver.name.split(' ')[0]}</div><div className="text-xs text-slate-500 font-medium">{driver.statusLabel}</div></div>
        </div>
      </GoogleOverlayMarker>;
    })}
  </>;
}

export function GoogleMonitorMap(props: GoogleMonitorMapProps) {
  const [error, setError] = useState(false);
  const apiKey = import.meta.env?.VITE_GOOGLE_MAPS_API_KEY?.trim();
  if (!apiKey || error) return <div className="absolute inset-0 grid place-items-center bg-slate-100 px-6 text-center text-sm text-slate-600" role="status">
    {error ? 'Google Maps could not load. Check the browser key, Maps JavaScript API, billing, and allowed website.' : 'Set VITE_GOOGLE_MAPS_API_KEY in client/.env.local to show the Google map.'}
  </div>;
  return <div className="absolute inset-0" style={{ background: MONITOR_MAP_BACKGROUND }} data-map-provider="google">
    <APIProvider apiKey={apiKey} language="en" onError={() => setError(true)}>
      <Map defaultCenter={MONITOR_CAMERA.center} defaultZoom={MONITOR_CAMERA.zoom} minZoom={4} maxZoom={19} reuseMaps
        {...monitorMapRendering(props.layerConfig, import.meta.env?.VITE_GOOGLE_MAPS_MAP_ID)}
        disableDefaultUI clickableIcons={false} gestureHandling="greedy"
        onClick={() => props.onMapClick?.()}>
        <MonitorMapContent {...props} />
      </Map>
    </APIProvider>
  </div>;
}
