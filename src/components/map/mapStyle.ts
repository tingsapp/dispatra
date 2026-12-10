/** Operational maps keep streets, area names, parks and rail lines but drop Google's place and transit-station pins,
 * so stops, vehicles and routes are the only coloured marks (like the driver app). Styles apply only without a cloud Map ID. */
export const CLEAN_MAP_STYLE: google.maps.MapTypeStyle[] = [
  { featureType: 'poi', elementType: 'labels', stylers: [{ visibility: 'off' }] },
  { featureType: 'transit.station', elementType: 'labels', stylers: [{ visibility: 'off' }] },
];

export const MONITOR_MAP_BACKGROUND = '#f7f7f7'; // Google's light land colour, shown while a fresh map draws its first tiles
export const NO_LABELS_MAP_STYLE: google.maps.MapTypeStyle[] = [{ elementType: 'labels', stylers: [{ visibility: 'off' }] }];

/** The Monitor uses Google's vector (WebGL) renderer, like the native driver map: it keeps drawing the current map while new
 * tiles load, where the raster renderer goes blank gray on every zoom and pan. Vector maps ignore JSON styles, so place pins
 * are hidden by the cloud style of `VITE_GOOGLE_MAPS_MAP_ID` when set, and only the labels-off map stays raster. */
export function monitorMapRendering({ mode, labels }: { mode: 'map' | 'satellite'; labels: boolean }, mapId?: string) {
  const mapTypeId = mode === 'map' ? 'roadmap' : labels ? 'hybrid' : 'satellite', backgroundColor = MONITOR_MAP_BACKGROUND;
  if (mode === 'map' && !labels) return { mapTypeId, backgroundColor, renderingType: 'RASTER' as google.maps.RenderingType, styles: NO_LABELS_MAP_STYLE };
  return { mapTypeId, backgroundColor, renderingType: 'VECTOR' as google.maps.RenderingType, mapId: mapId?.trim() || undefined };
}
