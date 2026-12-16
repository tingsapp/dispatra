import { JSDOM } from 'jsdom';
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import React from 'react';
import { APIProviderContext, APILoadingStatus, type APIProviderContextValue } from '@vis.gl/react-google-maps';
import { GoogleRoundedRoute } from '../src/components/map/GoogleRoundedRoute';
import { roundedRoutePath } from '../src/components/map/roundedRoutePath';
import { APP_ACCENT } from '../src/lib/appearance';
import { CLEAN_MAP_STYLE, NO_LABELS_MAP_STYLE, monitorMapRendering } from '../src/components/map/mapStyle';
import { INITIAL_JOBS } from './fixtures/mockData';
import { GoogleOrderMarkers, type LocatedOrderStop } from '../src/components/monitor/GoogleOrderMarkers';
import { ShipperStopMarker } from '../src/components/orders/ShipperStopMarker';

const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost' });
for (const name of ['window', 'document', 'navigator', 'HTMLElement', 'Element', 'Node', 'Event', 'KeyboardEvent', 'MouseEvent', 'CustomEvent', 'HTMLInputElement', 'NodeFilter', 'MutationObserver', 'getComputedStyle']) {
  Object.defineProperty(globalThis, name, { configurable: true, writable: true, value: dom.window[name as keyof Window] });
}
const { render, screen, cleanup, fireEvent, waitFor } = await import('@testing-library/react');
const { GoogleVehicleMarkers } = await import('../src/components/monitor/GoogleVehicleMarkers');
const pane = document.createElement('div');
const overlays = new Set<FakeOverlay>();
let cameraOffset = 0;
class FakeLatLng {
  constructor(public position: google.maps.LatLngLiteral) {}
}
class FakeOverlay {
  onAdd() {}
  draw() {}
  onRemove() {}
  getPanes() { return { overlayMouseTarget: pane, overlayLayer: pane }; }
  getProjection() {
    return { fromLatLngToDivPixel: ({ position }: FakeLatLng) => ({ x: position.lng * 100 + cameraOffset, y: position.lat * 100 }) };
  }
  setMap(map: unknown) {
    if (map) { overlays.add(this); this.onAdd(); this.draw(); }
    else { this.onRemove(); overlays.delete(this); }
  }
}
Object.defineProperty(globalThis, 'google', { configurable: true, value: { maps: { OverlayView: FakeOverlay, LatLng: FakeLatLng } } });
const context: APIProviderContextValue = {
  status: APILoadingStatus.LOADED, loadedLibraries: {}, importLibrary: async () => { throw new Error('Unexpected library load in overlay test'); },
  mapInstances: { default: { getCenter: () => new FakeLatLng({ lat: 0, lng: 0 }), getDiv: () => pane, addListener: () => ({ remove() {} }) } as unknown as google.maps.Map }, addMapInstance() {}, removeMapInstance() {}, clearMapInstances() {},
  map3dInstances: {}, addMap3DInstance() {}, removeMap3DInstance() {}, clearMap3DInstances() {}, internalUsageAttributionIds: null,
};
const stops: LocatedOrderStop[] = [
  { id: 'pickup-1', type: 'PICKUP', label: 'Pickup warehouse', lat: 49.2, lng: -123.1 },
  { id: 'drop-1', type: 'DROPOFF', label: 'First delivery', lat: 49.25, lng: -123.15 },
  { id: 'drop-2', type: 'DROPOFF', label: 'Final delivery', lat: 49.3, lng: -123.2 },
];
const job = { ...INITIAL_JOBS[0], lat: stops[2].lat, lng: stops[2].lng };
const tree = (props: React.ComponentProps<typeof GoogleOrderMarkers>) => React.createElement(APIProviderContext.Provider,
  { value: context }, React.createElement(GoogleOrderMarkers, props));
afterEach(() => { cleanup(); pane.remove(); cameraOffset = 0; assert.equal(overlays.size, 0); });

test('all stop circles select their order at the clicked location with mouse, Enter and Space', () => {
  document.body.appendChild(pane);
  const selections: [string, [number, number]][] = [];
  let mapClicks = 0;
  const backgroundClick = () => { mapClicks++; };
  pane.addEventListener('click', backgroundClick);
  try {
    render(tree({ job, stops, onSelect: (number, position) => selections.push([number, position]) }));
    const buttons = screen.getAllByRole('button');
    assert.equal(buttons.length, stops.length, 'The final stop replaces the overlapping order icon');
    stops.forEach((stop, index) => {
      const marker = buttons[index];
      assert.match(marker.getAttribute('aria-label')!, new RegExp(stop.label));
      assert.equal(marker.tabIndex, 0);
      assert.ok(marker.querySelector('svg > circle'));
      const circles = marker.querySelectorAll('svg > circle');
      if (stop.type === 'PICKUP') assert.equal(circles[0].getAttribute('fill'), '#171717', 'Pickup circles are black');
      else {
        assert.deepEqual([circles[0].getAttribute('fill'), circles[0].getAttribute('stroke'), circles[1].getAttribute('fill')], ['white', '#171717', '#171717'], 'Drop-offs are a black ring around a filled center dot');
        assert.equal(marker.querySelector('svg text'), null, 'Drop-offs no longer print a sequence number');
      }
      assert.equal(!!marker.querySelector('svg svg.lucide-package'), stop.type === 'PICKUP', 'Only pickups show the package icon');
      assert.equal(marker.title, '', 'The branded hover label replaces the native tooltip');
      assert.match(marker.getAttribute('aria-label')!, /At Risk$/, 'Every stop announces the order status');
      fireEvent.click(marker);
      fireEvent.keyDown(marker, { key: 'Enter' });
      fireEvent.keyDown(marker, { key: ' ' });
      fireEvent.keyDown(marker, { key: 'Escape' });
      assert.deepEqual(selections.slice(index * 3), Array.from({ length: 3 }, () => [job.jobNumber, [stop.lng, stop.lat]]));
    });
    assert.equal(screen.getAllByText('At Risk').length, stops.length, 'Every stop carries the status in its hover label');
    assert.equal(mapClicks, 0, 'Stop clicks do not dismiss order details through the map background');
  } finally { pane.removeEventListener('click', backgroundClick); }
});

test('overlays follow map projection and updated stop coordinates, then detach on unmount', () => {
  document.body.appendChild(pane);
  const view = render(tree({ job, stops, onSelect() {} }));
  const pickup = screen.getByRole('button', { name: /Pickup warehouse/ });
  const positioned = pickup.parentElement!;
  assert.equal(positioned.style.left, `${stops[0].lng * 100}px`);
  assert.equal(positioned.style.top, `${stops[0].lat * 100}px`);
  cameraOffset = 200;
  overlays.forEach(overlay => overlay.draw());
  assert.equal(positioned.style.left, `${stops[0].lng * 100 + 200}px`);
  const updated = stops.map(stop => stop.type === 'PICKUP' ? { ...stop, lat: 49.4, lng: -123.4 } : stop);
  view.rerender(tree({ job, stops: updated, onSelect() {} }));
  assert.equal(screen.getByRole('button', { name: /Pickup warehouse/ }), pickup, 'Position updates retain the marker DOM');
  assert.equal(positioned.style.left, `${-123.4 * 100 + 200}px`);
  assert.equal(positioned.style.top, `${49.4 * 100}px`);
  view.unmount();
  assert.equal(pane.childElementCount, 0);
});

test('stops have no persistent tag; a branded label appears on hover or keyboard focus', () => {
  document.body.appendChild(pane);
  render(tree({ job, stops, onSelect() {} }));
  for (const marker of screen.getAllByRole('button')) {
    assert.ok(marker.classList.contains('group/marker'));
    const card = marker.querySelector('[aria-hidden="true"].opacity-0')!;
    assert.ok(card, 'The label is hidden until hover or focus');
    assert.ok(card.classList.contains('group-hover/marker:opacity-100') && card.classList.contains('group-focus-visible/marker:opacity-100'));
    assert.ok(card.textContent!.includes(job.jobNumber));
    assert.equal(marker.querySelector('svg')!.getAttribute('class'), 'drop-shadow-[0_2px_3px_rgb(0_0_0/0.35)]', 'Stop glyphs carry the shared marker shadow');
  }
  const drop = screen.getByRole('button', { name: /Final delivery/ });
  assert.match(drop.textContent!, /Drop-off · Stop|Drop-off/);
  assert.ok(drop.textContent!.includes('Final delivery'));
  assert.ok(drop.parentElement!.classList.contains('map-overlay-marker'), 'Hovered markers can rise above neighbours');
});

test('orders without located stops retain their selectable status marker', () => {
  document.body.appendChild(pane);
  let selected: unknown;
  render(tree({ job, stops: [], onSelect: (...args) => { selected = args; } }));
  fireEvent.click(screen.getByRole('button', { name: `Order ${job.jobNumber}, At Risk` }));
  assert.deepEqual(selected, [job.jobNumber, [job.lng, job.lat]]);
  assert.equal(screen.getAllByRole('button').length, 1);
});

test('shipper shows the active pickup description and opens delivery details on click or keyboard focus', () => {
  document.body.appendChild(pane);
  const selections: string[] = [];
  render(React.createElement(APIProviderContext.Provider, { value: context },
    React.createElement(ShipperStopMarker, { position: { lat: 49.2, lng: -123.1 }, kind: 'PICKUP', number: 'DDO-1041', address: 'Warehouse', contactName: 'Dock team', selected: true, onSelect: () => selections.push('pickup') }),
    React.createElement(ShipperStopMarker, { position: { lat: 49.3, lng: -123.2 }, kind: 'DROPOFF', ordinal: 2, number: 'DDO-1041', address: 'Second recipient', selected: true, onSelect: () => selections.push('delivery') }),
    React.createElement(ShipperStopMarker, { position: { lat: 49.4, lng: -123.3 }, kind: 'PICKUP', number: 'DDO-1042', address: 'Other warehouse', selected: false, onSelect: () => selections.push('other') })));
  const pickup = screen.getByRole('button', { name: 'DDO-1041 · Pickup: Warehouse' });
  const delivery = screen.getByRole('button', { name: 'DDO-1041 · Drop-off 2: Second recipient' });
  assert.equal(screen.getAllByRole('tooltip').length, 1);
  assert.ok(screen.getByText('Warehouse')); assert.ok(screen.getByText('Contact: Dock team'));
  assert.equal(screen.queryByText('Delivery 2'), null); assert.equal(screen.queryByText('Other warehouse'), null);
  assert.equal(pickup.getAttribute('aria-current'), 'true');
  assert.equal(pickup.parentElement!.style.left, `${-123.1 * 100}px`);
  assert.equal(pickup.parentElement!.style.top, `${49.2 * 100}px`);
  fireEvent.focus(delivery);
  assert.ok(screen.getByText('Second recipient')); assert.ok(screen.getByText('Delivery 2'));
  assert.equal(delivery.getAttribute('aria-expanded'), 'true');
  assert.equal(delivery.querySelector('[role="tooltip"]')!.id, delivery.getAttribute('aria-describedby'));
  fireEvent.keyDown(delivery, { key: 'Escape' });
  assert.equal(delivery.getAttribute('aria-expanded'), 'false');
  fireEvent.click(delivery);
  assert.equal(document.activeElement, delivery, 'A pointer click focuses the marker so blur can dismiss its description');
  assert.ok(screen.getByText('Second recipient'));
  fireEvent.blur(delivery);
  assert.equal(screen.queryByText('Second recipient'), null);
  fireEvent.keyDown(delivery, { key: 'Enter' }); fireEvent.keyDown(delivery, { key: ' ' });
  assert.deepEqual(selections, ['delivery', 'delivery', 'delivery']);
  assert.ok(screen.getByText('Warehouse'), 'The active pickup description stays visible');
});

test('rounded route matches the driver app corners, keeps endpoints and handles duplicate points', () => {
  const points = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }];
  assert.equal(roundedRoutePath(points), 'M0,0L78,0Q100,0 100,22L100,100');
  assert.equal(roundedRoutePath([{ x: 0, y: 0 }, { x: 20, y: 0 }, { x: 20, y: 20 }]), 'M0,0L11,0Q20,0 20,9L20,20', 'Short segments cap the curve at 45%');
  const dense = [{ x: 0, y: 0 }, { x: 99, y: 1 }, { x: 100, y: 0 }, { x: 101, y: 50 }, { x: 100, y: 100 }];
  assert.equal(roundedRoutePath(dense), 'M0,0L78,0Q100,0 100,22L100,100', 'Jitter within tolerance rounds as one corner');
  assert.equal(roundedRoutePath([{ x: 0, y: 0 }, { x: 0, y: 0 }]), '');
  assert.ok(!roundedRoutePath([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }]).includes('NaN'));
  assert.deepEqual(points.at(-1), { x: 100, y: 100 }, 'Rendering never mutates the road coordinates');
});
test('Google route overlay rounds caps and joins, stays projected during camera changes and detaches cleanly', () => {
  document.body.appendChild(pane);
  const props = { id: 'own-order', points: [[0, 0], [0, 1], [1, 1]], selected: true };
  const routeTree = (selected: boolean) => React.createElement(APIProviderContext.Provider, { value: context }, React.createElement(GoogleRoundedRoute, { ...props, selected }));
  const view = render(routeTree(true));
  const path = pane.querySelector('svg[data-shipper-route="own-order"] path')!;
  assert.equal(path.getAttribute('stroke-linecap'), 'round');
  assert.equal(path.getAttribute('stroke-linejoin'), 'round');
  assert.equal(path.getAttribute('stroke-width'), '2.5');
  assert.equal(path.getAttribute('d'), 'M0,0L78,0Q100,0 100,22L100,100');
  const hit = [...pane.querySelectorAll('svg path')].find(node => node !== path)!;
  assert.equal(hit.getAttribute('d'), path.getAttribute('d'), 'The hover target follows the visible route');
  fireEvent.pointerEnter(hit);
  assert.equal(path.getAttribute('stroke'), APP_ACCENT, 'Hovering a route turns it accent blue');
  fireEvent.pointerLeave(hit);
  assert.equal(path.getAttribute('stroke'), '#171717');
  cameraOffset = 40;
  overlays.forEach(overlay => overlay.draw());
  assert.equal(path.getAttribute('d'), 'M40,0L118,0Q140,0 140,22L140,100');
  view.rerender(routeTree(false));
  assert.equal(path.getAttribute('stroke-width'), '2.5');
  view.unmount(); assert.equal(pane.childElementCount, 0);
});
test('vehicle approach reads gray, the order path black, and hovering either turns the linked route blue', () => {
  document.body.appendChild(pane);
  const hovers: boolean[] = [];
  const tree = (highlighted: boolean) => React.createElement(APIProviderContext.Provider, { value: context },
    React.createElement(GoogleRoundedRoute, { id: 'approach-r1', points: [[0, 0], [0, 1]], selected: true, approach: true, highlighted }),
    React.createElement(GoogleRoundedRoute, { id: 'order-1', points: [[0, 1], [1, 1]], selected: true, onHoverChange: hovered => hovers.push(hovered) }));
  const view = render(tree(false));
  const approach = pane.querySelector('svg[data-shipper-route="approach-r1"] path')!, order = pane.querySelector('svg[data-shipper-route="order-1"] path')!;
  assert.deepEqual([approach.getAttribute('stroke'), approach.getAttribute('stroke-opacity')], ['#171717', '0.6']);
  assert.deepEqual([order.getAttribute('stroke'), order.getAttribute('stroke-opacity')], ['#171717', '1']);
  const orderHit = [...pane.querySelectorAll('svg path')].find(node => node.getAttribute('stroke') === 'transparent' && node.getAttribute('d') === order.getAttribute('d'))!;
  fireEvent.pointerEnter(orderHit);
  assert.deepEqual(hovers, [true], 'The map learns which route is hovered');
  view.rerender(tree(true));
  assert.deepEqual([approach.getAttribute('stroke'), approach.getAttribute('stroke-opacity')], [APP_ACCENT, '1'], 'The linked approach turns blue');
  fireEvent.pointerLeave(orderHit); view.rerender(tree(false));
  assert.deepEqual(hovers, [true, false]);
  assert.deepEqual([approach.getAttribute('stroke'), approach.getAttribute('stroke-opacity')], ['#171717', '0.6']);
  view.unmount();
});
test('Monitor routes stay invisible and ignore pointer hover until a marker highlights them, then show solid black', () => {
  document.body.appendChild(pane);
  const tree = (highlighted: boolean) => React.createElement(APIProviderContext.Provider, { value: context },
    React.createElement(GoogleRoundedRoute, { id: 'route-r1', points: [[0, 0], [1, 1]], selected: true, hidden: true, highlighted }));
  const view = render(tree(false));
  const line = pane.querySelector('svg[data-shipper-route="route-r1"] path')!;
  const hit = [...pane.querySelectorAll('svg path')].find(node => node.getAttribute('stroke') === 'transparent') as SVGPathElement;
  assert.equal(line.getAttribute('stroke-opacity'), '0');
  assert.equal(hit.style.pointerEvents, 'none', 'The line itself is not hoverable');
  view.rerender(tree(true));
  assert.deepEqual([line.getAttribute('stroke'), line.getAttribute('stroke-opacity')], ['#171717', '1'], 'A hovered marker reveals its route');
  view.rerender(tree(false));
  assert.equal(line.getAttribute('stroke-opacity'), '0');
  view.unmount();
});
test('hovering a stop reports its order and hovering a vehicle reports every Route assigned to it', () => {
  document.body.appendChild(pane);
  const hovers: boolean[] = [];
  const stopView = render(tree({ job, stops, onSelect: () => {}, onHoverChange: hovered => hovers.push(hovered) }));
  const stop = screen.getAllByRole('button')[0];
  fireEvent.pointerEnter(stop); fireEvent.pointerLeave(stop);
  assert.deepEqual(hovers, [true, false]);
  stopView.unmount();
  const reported: string[][] = [];
  const routes = [{ id: 'R1', vehicle_id: 'V1' }, { id: 'R2', vehicle_id: 'V1' }, { id: 'R3', vehicle_id: 'V2' }] as unknown as React.ComponentProps<typeof GoogleVehicleMarkers>['routes'];
  const vehicleView = render(React.createElement(APIProviderContext.Provider, { value: context }, React.createElement(GoogleVehicleMarkers,
    { vehicles: [{ id: 'V1', label: 'V1', lat: 49.2, lng: -123.1, source: 'GPS', unavailable: false }], routes, onHoverRoutes: ids => reported.push(ids) })));
  const vehicle = screen.getByRole('button', { name: 'Vehicle V1, Live GPS' });
  fireEvent.pointerEnter(vehicle); fireEvent.pointerLeave(vehicle);
  assert.deepEqual(reported, [['R1', 'R2'], []]);
  vehicleView.unmount();
});

test('vehicles sharing a yard get their own side-by-side markers, rise on hover, support keyboard dismissal and distinguish live GPS', async () => {
  document.body.appendChild(pane);
  const vehicles = ['V1', 'V2'].map((id, index) => ({ id, label: id, lat: 49.2, lng: -123.1, source: 'PARKING' as const, address: 'Yard address', unavailable: false, offset: { x: index ? 10 : -10, y: 0 } }));
  const opened: string[] = [];
  const wrap = (rows: typeof vehicles | Array<Omit<typeof vehicles[number], 'source'> & { source: 'GPS' }>) => React.createElement(APIProviderContext.Provider, { value: context }, React.createElement(GoogleVehicleMarkers, { vehicles: rows, onOpenVehicle: id => opened.push(id) }));
  const view = render(wrap(vehicles));
  const [first, second] = ['V1', 'V2'].map(id => screen.getByRole('button', { name: `Vehicle ${id}, Parking address` }));
  assert.equal((second.firstElementChild as HTMLElement).style.transform, 'translate(10px, 0px)', 'Each vehicle keeps its own place in the row');
  assert.match(first.querySelector('[aria-hidden="true"].opacity-0')!.textContent!, /V1.*Parking.*No driver attached/);
  assert.ok(first.querySelector('.rounded-full.bg-app-accent.border-white svg.lucide-truck'), 'Vehicles without a driver use a blue circle with a white border and a centered truck');
  fireEvent.pointerEnter(second);
  assert.equal(second.parentElement!.style.zIndex, '200', 'A hovered marker rises above its neighbours');
  fireEvent.pointerLeave(second);
  assert.equal(second.parentElement!.style.zIndex, '30');
  fireEvent.keyDown(second, { key: 'Enter' });
  const dialog = await screen.findByRole('dialog', { name: 'Vehicle location details' });
  assert.match(dialog.textContent!, /Vehicle V2/);
  fireEvent.click(screen.getByRole('button', { name: 'View vehicle' }));
  assert.deepEqual(opened, ['V2']);
  fireEvent.click(first);
  fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
  assert.equal(screen.queryByRole('dialog'), null);
  view.rerender(wrap([{ ...vehicles[0], source: 'GPS' }]));
  const live = screen.getByRole('button', { name: 'Vehicle V1, Live GPS' });
  assert.equal(live.querySelector('.bg-app-accent span'), null, 'A single live vehicle has no badge');
  assert.equal(live.title, '');
  assert.match(live.querySelector('[aria-hidden="true"].opacity-0')!.textContent!, /V1.*Live GPS.*No driver attached/, 'Vehicles show a branded hover label');
  view.rerender(wrap([{ ...vehicles[0], source: 'GPS', driverName: 'Ana Ruiz', driverAvatar: 'https://example.test/ana.png' } as typeof vehicles[number] & { source: 'GPS' }]));
  const driven = screen.getByRole('button', { name: 'Vehicle V1, Live GPS' });
  assert.equal(driven.querySelector('img.rounded-full')!.getAttribute('src'), 'https://example.test/ana.png', 'Vehicles with a driver show the driver avatar');
  assert.equal(driven.querySelector('svg.lucide-truck'), null);
  view.rerender(wrap([{ ...vehicles[0], source: 'GPS', driverName: 'Ana Ruiz' } as typeof vehicles[number] & { source: 'GPS' }]));
  assert.equal(screen.getByRole('button', { name: 'Vehicle V1, Live GPS' }).querySelector('.ring-neutral-900')!.textContent, 'A', 'Drivers without a photo show their initial');
});

test('focusVehicle opens the matching Monitor vehicle popup once per request and respects dismissal', async () => {
  document.body.appendChild(pane);
  const vehicles = [
    { id: 'V1', label: 'V1', lat: 49.2, lng: -123.1, source: 'PARKING' as const, address: 'Yard A', unavailable: false },
    { id: 'V2', label: 'V2', lat: 49.2, lng: -123.1, source: 'PARKING' as const, address: 'Yard A', unavailable: false },
    { id: 'V3', label: 'V3', lat: 49.25, lng: -123.15, source: 'GPS' as const, driverName: 'Dana', unavailable: false },
  ];
  const renderMarkers = (rows: typeof vehicles, focusVehicle: { id: string; key: number } | null) =>
    React.createElement(APIProviderContext.Provider, { value: context }, React.createElement(GoogleVehicleMarkers, { vehicles: rows, focusVehicle }));
  const view = render(renderMarkers(vehicles, null));
  assert.equal(screen.queryByRole('dialog', { name: 'Vehicle location details' }), null);
  const firstFocus = { id: 'V2', key: 1 };
  view.rerender(renderMarkers(vehicles, firstFocus));
  const sharedDialog = await screen.findByRole('dialog', { name: 'Vehicle location details' });
  assert.match(sharedDialog.textContent!, /Vehicle V2/);
  fireEvent.click(screen.getByRole('button', { name: 'Close vehicle details' }));
  assert.equal(screen.queryByRole('dialog', { name: 'Vehicle location details' }), null);
  view.rerender(renderMarkers(vehicles.map(v => ({ ...v })), firstFocus));
  assert.equal(screen.queryByRole('dialog', { name: 'Vehicle location details' }), null, 'Refreshes do not reopen a dismissed popup');
  view.rerender(renderMarkers(vehicles, { id: 'V3', key: 2 }));
  const liveDialog = await screen.findByRole('dialog', { name: 'Vehicle location details' });
  assert.match(liveDialog.textContent!, /Vehicle V3/);
});
test('operational maps hide place and transit-station pins but keep street and area names', () => {
  const hidden = CLEAN_MAP_STYLE.filter(rule => rule.stylers?.some(styler => (styler as { visibility?: string }).visibility === 'off')).map(rule => rule.featureType);
  assert.deepEqual(hidden, ['poi', 'transit.station']);
  assert.ok(!CLEAN_MAP_STYLE.some(rule => !rule.featureType || rule.featureType.startsWith('road') || rule.featureType.startsWith('administrative')), 'Streets and area names stay visible');
});
test('the Monitor renders vector maps that keep tiles while zooming, raster only for the labels-off style', () => {
  assert.deepEqual(monitorMapRendering({ mode: 'map', labels: true }), { mapTypeId: 'roadmap', backgroundColor: '#f7f7f7', renderingType: 'VECTOR', mapId: undefined });
  assert.equal(monitorMapRendering({ mode: 'map', labels: true }, ' clean-id ').mapId, 'clean-id');
  assert.equal(monitorMapRendering({ mode: 'satellite', labels: true }, 'clean-id').mapTypeId, 'hybrid');
  assert.equal(monitorMapRendering({ mode: 'satellite', labels: false }).renderingType, 'VECTOR');
  const plain = monitorMapRendering({ mode: 'map', labels: false }, 'clean-id');
  assert.deepEqual([plain.renderingType, plain.styles, 'mapId' in plain], ['RASTER', NO_LABELS_MAP_STYLE, false]);
});
