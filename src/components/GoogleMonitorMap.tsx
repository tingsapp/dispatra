import { GoogleRoundedRoute } from './map/GoogleRoundedRoute';
import { APP_ACCENT } from '../lib/appearance';
import { APIProvider, Map, Polyline, useMap } from '@vis.gl/react-google-maps';
import { Plane, Truck } from 'lucide-react';
import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { useQueries } from '@tanstack/react-query';
import { operations, type Route } from '../operations/api';
import { isActiveRoute, useRouteRoadPaths } from './monitor/useRouteRoadPaths';
import { companySlugForCurrentPath } from '../lib/pageRoutes';
import { BLUE_ROUTE_WAYPOINTS, GREEN_ROUTE_WAYPOINTS, ORANGE_ROUTE_WAYPOINTS, INITIAL_DRIVERS, INITIAL_JOBS } from '../data/mockData';
import type { Driver, Job, MapLayerConfig } from '../types';
import { GoogleOverlayMarker } from './monitor/GoogleOverlayMarker';
import { GoogleOrderMarkers } from './monitor/GoogleOrderMarkers';
import { GoogleVehicleMarkers } from './monitor/GoogleVehicleMarkers';
import { VehicleMarkerCircle } from './map/VehicleMarkerCircle';
import { MONITOR_MAP_BACKGROUND, monitorMapRendering } from './map/mapStyle';
import { locatedOrderStops, separateStopMarkers, validMapPoint, type MapVehicle } from './monitor/mapLocations';
import { MONITOR_CAMERA } from './monitor/mapScene';
import { isActiveMonitorOrder } from './monitor/orderVisibility';
import { fitMonitorPoints as fitPoints, useMonitorMapCamera } from './monitor/useMonitorMapCamera';
export { VANCOUVER_CENTER_LNG_LAT } from './monitor/mapScene';

interface MarkerScreenPositions {
  d14?: { x: number; y: number } | null;
  job461?: { x: number; y: number } | null;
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
  demo?: boolean;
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
  onDriverTelemetry?: (driverId: string, telemetry: { eta: string; distance: string; speed?: number }) => void;
  onDriverTelemetryUpdate?: (driverId: string, telemetry: { eta: string; distance: string; speed?: number }) => void;
  mapInstanceRef?: React.MutableRefObject<MapController | null>;
  mapRef?: React.MutableRefObject<MapController | null>;
}

const path = (waypoints: [number, number][]): google.maps.LatLngLiteral[] =>
  waypoints.map(([lat, lng]) => ({ lat, lng }));
const BLUE_PATH = path(BLUE_ROUTE_WAYPOINTS);
const GREEN_PATH = path(GREEN_ROUTE_WAYPOINTS);
const ORANGE_PATH = path(ORANGE_ROUTE_WAYPOINTS);

/** Order road paths on the live map. */

function routePosition(progress: number) {
  const waypoints = BLUE_ROUTE_WAYPOINTS;
  const segmentLengths = waypoints.slice(1).map((point, index) =>
    Math.hypot((point[1] - waypoints[index][1]) * 75, (point[0] - waypoints[index][0]) * 111));
  const total = segmentLengths.reduce((sum, length) => sum + length, 0);
  const distance = progress * total;
  let passed = 0;
  for (let index = 0; index < segmentLengths.length; index++) {
    const length = segmentLengths[index];
    if (passed + length >= distance || index === segmentLengths.length - 1) {
      const fraction = length ? (distance - passed) / length : 0;
      const [lat, lng] = waypoints[index];
      const [nextLat, nextLng] = waypoints[index + 1];
      const point = { lat: lat + (nextLat - lat) * fraction, lng: lng + (nextLng - lng) * fraction };
      const heading = Math.atan2((nextLng - lng) * Math.cos(point.lat * Math.PI / 180), nextLat - lat) * 180 / Math.PI;
      return { ...point, heading: (heading + 360) % 360, distanceRemainingKm: Math.max(0.2, Math.round((1 - progress) * total * 10) / 10) };
    }
    passed += length;
  }
  return { lat: waypoints[0][0], lng: waypoints[0][1], heading: 0, distanceRemainingKm: 0 };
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
  const progress = useRef(0.65);
  const initialPosition = useRef(routePosition(0.65));
  const [movingDriver, setMovingDriver] = useState(initialPosition.current);
  const movingDriverRef = useRef(initialPosition.current);
  const propsRef = useRef(props);
  propsRef.current = props;
  const allPointsRef = useRef<[number, number][]>([]);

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
      const jobs = current.jobs ?? (current.demo === false ? [] : INITIAL_JOBS);
      const drivers = current.demo === false ? current.drivers ?? [] : current.drivers?.length ? current.drivers : INITIAL_DRIVERS;
      const d14 = current.demo === false ? null : project([movingDriverRef.current.lng, movingDriverRef.current.lat]);
      const job461 = jobs.find(job => job.jobNumber === '#461');
      const selectedDriver = drivers.find(driver => driver.id === current.selectedDriverId);
      const selectedJob = jobs.find(job => job.jobNumber === current.selectedJobId);
      const positions: MarkerScreenPositions = {
        d14,
        job461: job461 && Number.isFinite(job461.lng) && Number.isFinite(job461.lat) ? project([job461.lng, job461.lat]) : null,
        driver: selectedDriver && Number.isFinite(selectedDriver.lng) && Number.isFinite(selectedDriver.lat) ? project([selectedDriver.lng, selectedDriver.lat]) : d14,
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

  useEffect(() => {
    if (props.active === false || props.demo === false) return;
    let animationFrame = 0;
    let lastTime = performance.now();
    let lastPosition = 0;
    let lastTelemetry = 0;
    const tick = (time: number) => {
      const delta = Math.min(Math.max((time - lastTime) / 1000, 0), 0.1);
      lastTime = time;
      progress.current += delta * 0.012;
      if (progress.current > 0.98) progress.current = 0.02;
      const next = routePosition(progress.current);
      movingDriverRef.current = next;
      if (time - lastPosition > 150) {
        lastPosition = time;
        setMovingDriver(next);
        updatePositions();
      }
      if (time - lastTelemetry > 3000) {
        lastTelemetry = time;
        const distance = next.distanceRemainingKm;
        (propsRef.current.onDriverTelemetry ?? propsRef.current.onDriverTelemetryUpdate)?.('D14', {
          eta: `${Math.max(1, Math.round(distance * 1.8))} min (${distance} km)`,
          distance: `${distance} km`,
          speed: Math.round(48 + Math.sin(time / 1000) * 8)
        });
      }
      animationFrame = requestAnimationFrame(tick);
    };
    animationFrame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animationFrame);
  }, [updatePositions, props.active, props.demo]);

  // A missing final coordinate must not hide valid pickups or intermediate visits.
  const visibleJobs = separateStopMarkers((props.jobs ?? (props.demo === false ? [] : INITIAL_JOBS))
    .filter(isActiveMonitorOrder).map(job => ({ job, stops: locatedOrderStops(job) }))
    .filter(({ job, stops }) => stops.length > 0 || props.demo !== false && validMapPoint(job.lat, job.lng)));
  // Provider road geometry is an overlay; the Google map and GPS markers stay in place. An Order on an active Route is
  // drawn as part of its Route's one line in stop order; only Orders without one get their own pickup-to-drop-off line.
  const slug = props.demo === false ? companySlugForCurrentPath() : null;
  const routed = new Set((props.routes ?? []).filter(isActiveRoute).map(route => route.id));
  const ownLine = visibleJobs.filter(({ job }) => !(job.routeId && routed.has(job.routeId)));
  const pathQueries = useQueries({ queries: ownLine.map(({ job, stops }) => ({
    queryKey: ['operations', slug, 'road-path', job.id, job.version, stops.map(stop => `${stop.lat},${stop.lng}`).join('|')],
    queryFn: () => operations.orderRoadPath(slug!, job.id),
    enabled: !!slug && stops.length > 1 && props.active !== false, staleTime: 120_000, gcTime: 180_000,
    retry: false, refetchOnWindowFocus: false, refetchOnReconnect: false,
  })) });
  const roadPaths: Record<string, google.maps.LatLngLiteral[]> = Object.fromEntries(ownLine.flatMap(({ job }, index) => {
    const points = pathQueries[index]?.data?.points;
    return points ? [[job.id, points.map(([lat, lng]) => ({ lat, lng }))]] : [];
  }));
  const routeLines = useRouteRoadPaths(slug, props.routes ?? [], visibleJobs.map(({ job }) => job), props.vehicles ?? [], props.active !== false);
  const [hoveredRoute, setHoveredRoute] = useState<string | null>(null);
  const [focusedRoutes, setFocusedRoutes] = useState<string[]>([]);
  const hasPreview = pathQueries.some(query => query.data?.preview && query.data.points.length > 1);
  const failedPaths = pathQueries.filter(query => query.isError).length;
  const locatedDrivers = (props.demo === false && props.vehicles === undefined ? props.drivers ?? [] : [])
    .filter(driver => Number.isFinite(driver.lat) && Number.isFinite(driver.lng));
  const allPoints: [number, number][] = [
    ...visibleJobs.flatMap(({ job, stops }) => stops.length ? stops.map(stop => [stop.lng, stop.lat] as [number, number]) : [[job.lng, job.lat] as [number, number]]),
    ...Object.values(roadPaths).flatMap(points => points.map(({ lng, lat }) => [lng, lat] as [number, number])),
    ...routeLines.paths.flatMap(path => path.points.map(([lat, lng]) => [lng, lat] as [number, number])),
    ...locatedDrivers.map(driver => [driver.lng, driver.lat] as [number, number]),
    ...(props.vehicles ?? []).map(vehicle => [vehicle.lng, vehicle.lat] as [number, number]),
  ];
  allPointsRef.current = allPoints;
  useMonitorMapCamera(map, allPoints, [
    ...visibleJobs.map(({ job }) => `order:${job.id}`), ...locatedDrivers.map(driver => `driver:${driver.id}`),
    ...(props.vehicles ?? []).map(vehicle => `vehicle:${vehicle.id}`),
  ], props.demo === false && props.active !== false);

  // Hovering a line highlights it: a Route's line, or an unassigned Order's own path.
  const routeHover = (group: string) => ({ highlighted: hoveredRoute === group || focusedRoutes.includes(group),
    onHoverChange: (hovered: boolean) => setHoveredRoute(current => hovered ? group : current === group ? null : current) });

  return <>
    <GoogleTraffic enabled={props.active !== false && props.layerConfig.traffic} />
    <GoogleVehicleMarkers vehicles={props.vehicles ?? []} onOpenVehicle={props.onOpenVehicle} routes={props.routes} jobs={props.jobs} timeZone={props.timeZone}
      onSelectJob={jobNumber => props.onSelectJob(jobNumber)} onFocusRoutes={setFocusedRoutes} focusVehicle={props.focusVehicle} />
    {(hasPreview || failedPaths > 0 || routeLines.failed > 0) &&
      <div className="absolute bottom-8 right-16 z-10 max-w-[calc(100%-5rem)] rounded bg-white/95 px-2 py-1 text-[10px] text-slate-600" aria-label="Route information">
        {hasPreview && <div>Road preview · no vehicle assigned</div>}
        {failedPaths > 0 && <div role="status">Route unavailable for {failedPaths} {failedPaths === 1 ? 'order' : 'orders'}</div>}
        {routeLines.failed > 0 && <div role="status">Road line unavailable for {routeLines.failed} {routeLines.failed === 1 ? 'route' : 'routes'}</div>}
      </div>}
    {props.demo !== false && <>
    {visibleJobs.some(({ job }) => job.assignedDriverId === 'D14') && <><Polyline path={BLUE_PATH} strokeColor={APP_ACCENT} strokeOpacity={0.8} strokeWeight={7} clickable={false} />
    <Polyline path={BLUE_PATH} strokeColor={APP_ACCENT} strokeWeight={4} clickable={false} /></>}
    {visibleJobs.some(({ job }) => job.assignedDriverId === 'D28') && <><Polyline path={GREEN_PATH} strokeColor="#047857" strokeOpacity={0.7} strokeWeight={5} clickable={false} />
    <Polyline path={GREEN_PATH} strokeColor="#34d399" strokeWeight={3} clickable={false} /></>}
    {visibleJobs.some(({ job }) => job.routeId === 'orange-route') && <><Polyline path={ORANGE_PATH} strokeColor="#c2410c" strokeOpacity={0.7} strokeWeight={5} clickable={false} />
    <Polyline path={ORANGE_PATH} strokeColor="#fb923c" strokeWeight={3} clickable={false} /></>}

    <GoogleOverlayMarker position={{ lat: 49.196, lng: -123.184 }} label="Vancouver Airport cargo">
      <div className="flex items-center gap-1.5 bg-white/95 backdrop-blur-sm px-2.5 py-1 rounded-full shadow-md border border-app-accent/20 text-app-accent font-semibold text-xs whitespace-nowrap">
        <Plane className="w-3.5 h-3.5" /> Vancouver Airport (YVR Cargo)
      </div>
    </GoogleOverlayMarker>
    </>}
    {routeLines.paths.map(path => <GoogleRoundedRoute key={path.id} id={`route-${path.id}`} points={path.points} selected={true}
      {...routeHover(path.id)} />)}
    {visibleJobs.map(({ job, stops }) => {
      const path = roadPaths[job.id];
      return <Fragment key={job.id}>
        {path && path.length > 1 && <GoogleRoundedRoute id={job.id} points={path.map(point => [point.lat, point.lng])} selected={true}
          {...routeHover(job.routeId ?? job.id)} />}
        <GoogleOrderMarkers job={job} stops={stops} onSelect={props.onSelectJob} />
      </Fragment>;
    })}
    {props.demo !== false && <GoogleOverlayMarker id="d14-marker-container" position={{ lat: movingDriver.lat, lng: movingDriver.lng }} label="Driver D14, Arles" onSelect={() => props.onSelectDriver('D14', [movingDriverRef.current.lng, movingDriverRef.current.lat])}>
      <div className="relative group flex items-center justify-center w-[46px] h-[46px]">
        <div className="absolute inset-0 rounded-full bg-app-accent/25 animate-radar-ping pointer-events-none" />
        <div className="absolute inset-1.5 rounded-full bg-app-accent/20 animate-radar-ping-fast pointer-events-none" />
        <VehicleMarkerCircle heading={movingDriver.heading} className="group-hover:scale-110 transition-transform" />
        <div className="absolute -top-6 left-1/2 -translate-x-1/2 bg-slate-900/90 text-white text-xs font-bold px-2 py-0.5 rounded-md shadow-sm whitespace-nowrap pointer-events-none">D14 • Arles</div>
      </div>
    </GoogleOverlayMarker>
    }
    {(props.demo === false ? props.vehicles === undefined ? props.drivers ?? [] : [] : props.drivers?.length ? props.drivers : INITIAL_DRIVERS).filter(driver => (props.demo === false || driver.id !== 'D14') && Number.isFinite(driver.lat) && Number.isFinite(driver.lng)).map(driver => {
      const available = driver.status === 'available';
      const label = props.demo === false ? `Driver ${driver.driverNumber ?? driver.name}, ${driver.name}` : driver.id === 'D28' ? 'Driver D28, Marcus' : driver.id === 'D09' ? 'Driver D09, available' : `Driver ${driver.id}, ${driver.name}`;
      return <GoogleOverlayMarker key={driver.id} position={{ lat: driver.lat, lng: driver.lng }} label={label}
        onSelect={() => props.onSelectDriver(driver.id, [driver.lng, driver.lat])}>
        <div className="flex items-center gap-2 bg-white rounded-full px-2.5 py-1 shadow-lg border border-slate-200/90 hover:border-emerald-300 transition-all whitespace-nowrap">
          <div className={`w-6 h-6 rounded-full ${available ? 'bg-emerald-500' : driver.status === 'offline' ? 'bg-slate-400' : 'bg-app-accent'} text-white grid place-items-center shrink-0`}><Truck className="w-3.5 h-3.5" /></div>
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
