import type { components } from '../portal/schema';
import { client, unwrap } from '../portal/api';

export type Address = components['schemas']['Address'];
export type Shipper = components['schemas']['ShipperView'];
export type Driver = components['schemas']['DriverView'];
export type Vehicle = components['schemas']['VehicleView'];
export type CatalogItem = components['schemas']['CatalogView'];
export type RateCard = components['schemas']['RateView'];
export type Order = components['schemas']['OrderView'];
export type Route = components['schemas']['RouteView'];
export type Quote = components['schemas']['QuoteView'];
export type ShipperInput = components['schemas']['ShipperData'];
export type DriverInput = components['schemas']['DriverData'];
export type VehicleInput = components['schemas']['VehicleData-Input'];
export type RateInput = components['schemas']['RateData-Input'];
export type CatalogInput = components['schemas']['CatalogData-Input'];
export type Booking = components['schemas']['Booking-Input'];
export type SyncView = components['schemas']['SyncView'];
export type SyncChange = components['schemas']['SyncChange'];
export type AppNotification = components['schemas']['NotificationView'];
export type CompanyActivityEntry = components['schemas']['CompanyActivityEntry'];
export type AssistantQuestion = components['schemas']['WorkspaceAssistantQuestion'];
export type AssistantReply = components['schemas']['AssistantReply'];
export type BriefingTotals = components['schemas']['BriefingTotals'];
export type AssistantReference = components['schemas']['AssistantReference'];
export type AssistantAction = components['schemas']['AssistantAction'];
export type AssistantChange = components['schemas']['AssistantChange'];
export type Mailbox = components['schemas']['MailboxView'];
export type MailboxInput = components['schemas']['MailboxInput'];
export type EmailIntake = components['schemas']['IntakeView'];
export type EmailIntakeDetail = components['schemas']['IntakeDetail'];
export type EmailIntakeStatus = EmailIntake['status'];
export type DraftBooking = components['schemas']['DraftBooking'];
export type DraftShipment = components['schemas']['DraftShipment-Input'];
export type ShipperDraft = components['schemas']['ShipperDraftView'];
export type DispatchDecision = components['schemas']['DecisionView'];
export type TmsView = components['schemas']['TmsView'];
export type TmsInput = components['schemas']['TmsInput'];
export type FleetSyncResult = components['schemas']['FleetSyncResult'];
export type FeeInvoice = components['schemas']['FeeInvoiceView'];
export type CarrierDocument = components['schemas']['CarrierDocumentView'];
export type CarrierDocumentInput = components['schemas']['CarrierDocumentInput'];
export type TmsInboxItem = components['schemas']['InboxView'];
export type ApiWebhookView = components['schemas']['ApiWebhookView'];
export type ApiWebhookInput = components['schemas']['ApiWebhookInput'];

const key = () => crypto.randomUUID();
const company = (slug: string) => ({ slug });
const entity = (slug: string, identity: string) => ({ slug, identity });
const mutation = () => ({ 'Idempotency-Key': key() });

/** Operational records are always read from the tenant API. A page can request subsequent UUID pages without local fixtures. */
export const operations = {
  assistant: async (slug: string, body: AssistantQuestion, signal?: AbortSignal) => unwrap(await client.POST('/api/v1/companies/{slug}/assistant/messages', { body, signal, params: { path: company(slug) } })),
  briefing: async (slug: string) => unwrap(await client.GET('/api/v1/companies/{slug}/assistant/briefing', { params: { path: company(slug) } })),
  /** Confirms a chat-prepared assignment; the key is stable per proposal so a retried click cannot assign twice. */
  confirmAssistantAction: async (slug: string, action: AssistantAction) => unwrap(await client.POST('/api/v1/companies/{slug}/assistant/actions/assign', { body: { order_id: action.order_id, order_version: action.order_version, driver_id: action.driver_id }, params: { path: company(slug), header: { 'Idempotency-Key': `ca-${action.order_id.replaceAll('-', '')}-${action.order_version}-${action.driver_id.replaceAll('-', '').slice(0, 24)}` } } })),
  /** Confirms a chat-drafted record change; `operationKey` is fixed per proposal so a retried click saves it once. */
  confirmAssistantChange: async (slug: string, change: AssistantChange, operationKey: string) => unwrap(await client.POST('/api/v1/companies/{slug}/assistant/actions/change', { body: { operation: change.operation, target_id: change.target_id ?? null, body: change.body }, params: { path: company(slug), header: { 'Idempotency-Key': operationKey } } })),
  sync: async (slug: string, cursor?: string) => unwrap(await client.GET('/api/v1/companies/{slug}/sync', { params: { path: company(slug), query: { cursor } } })),
  notifications: async (slug: string, before?: string) => unwrap(await client.GET('/api/v1/companies/{slug}/notifications', { params: { path: company(slug), query: { limit: 50, before } } })),
  readNotification: async (slug: string, row: AppNotification) => unwrap(await client.POST('/api/v1/companies/{slug}/notifications/{identity}/read', { body: { version: row.version }, params: { path: entity(slug, row.id), header: mutation() } })),
  readAllNotifications: async (slug: string) => unwrap(await client.POST('/api/v1/companies/{slug}/notifications/read-all', { params: { path: company(slug), header: mutation() } })),
  acknowledgeRoute: async (slug: string, route: components['schemas']['RouteView'], operationKey: string) => unwrap(await client.POST('/api/v1/companies/{slug}/driver/routes/{identity}/acknowledge', { body: { version: route.version, generation: route.generation }, params: { path: entity(slug, route.id), header: { 'Idempotency-Key': operationKey } } })),
  driverProfile: async (slug: string) => unwrap(await client.GET('/api/v1/companies/{slug}/driver/profile', { params: { path: company(slug) } })),
  updateDriverProfile: async (slug: string, data: components['schemas']['DriverProfileUpdate']) => unwrap(await client.PATCH('/api/v1/companies/{slug}/driver/profile', { body: data, params: { path: company(slug), header: mutation() } })),
  driverOrders: async (slug: string) => unwrap(await client.GET('/api/v1/companies/{slug}/driver/orders', { params: { path: company(slug) } })),
  driverRoutes: async (slug: string, after?: string) => unwrap(await client.GET('/api/v1/companies/{slug}/driver/routes', { params: { path: company(slug), query: { limit: 100, after } } })),
  driverRouteRoadPath: async (slug: string, identity: string) => unwrap(await client.GET('/api/v1/companies/{slug}/driver/routes/{identity}/road-path', { params: { path: entity(slug, identity) } })),
  startDuty: async (slug: string) => unwrap(await client.POST('/api/v1/companies/{slug}/driver/duty', { body: {}, params: { path: company(slug), header: mutation() } })),
  endDuty: async (slug: string, duty: components['schemas']['DutyView']) => unwrap(await client.POST('/api/v1/companies/{slug}/driver/duty/{identity}/end', { body: { version: duty.version, ended_at: new Date().toISOString() }, params: { path: entity(slug, duty.id), header: mutation() } })),
  driverLocation: async (slug: string, dutyId: string, position: GeolocationPosition) => unwrap(await client.POST('/api/v1/companies/{slug}/driver/location', { body: { duty_id: dutyId, captured_at: new Date(position.timestamp).toISOString(), latitude: position.coords.latitude, longitude: position.coords.longitude, accuracy_m: Math.max(position.coords.accuracy, 0.1), location_permission: 'GRANTED' }, params: { path: company(slug), header: mutation() } })),
  startRoute: async (slug: string, route: components['schemas']['RouteView']) => unwrap(await client.POST('/api/v1/companies/{slug}/driver/routes/{identity}/start', { body: { version: route.version, generation: route.generation, supports_live_updates: true }, params: { path: entity(slug, route.id), header: mutation() } })),
  arriveStop: async (slug: string, route: components['schemas']['RouteView'], visitId: string) => unwrap(await client.POST('/api/v1/companies/{slug}/driver/routes/{identity}/stops/{visit_id}/arrive', { body: { version: route.version, generation: route.generation, captured_at: new Date().toISOString() }, params: { path: { slug, identity: route.id, visit_id: visitId }, header: mutation() } })),
  completeStop: async (slug: string, route: components['schemas']['RouteView'], visitId: string, body: Pick<components['schemas']['StopCommand'], 'quantities' | 'recipient_name' | 'unattended' | 'safe_placement' | 'evidence_ids'>) => unwrap(await client.POST('/api/v1/companies/{slug}/driver/routes/{identity}/stops/{visit_id}/complete', { body: { ...body, outcome: 'DELIVERED', version: route.version, generation: route.generation, captured_at: new Date().toISOString() }, params: { path: { slug, identity: route.id, visit_id: visitId }, header: mutation() } })),
  finishRoute: async (slug: string, route: components['schemas']['RouteView']) => unwrap(await client.POST('/api/v1/companies/{slug}/driver/routes/{identity}/finish', { body: { version: route.version, generation: route.generation }, params: { path: entity(slug, route.id), header: mutation() } })),
  stopEvidence: async (slug: string, stopId: string) => unwrap(await client.GET('/api/v1/companies/{slug}/driver/stops/{identity}/evidence', { params: { path: entity(slug, stopId) } })),
  reportStopIssue: async (slug: string, stopId: string, reasons: string[], description: string) => unwrap(await client.POST('/api/v1/companies/{slug}/driver/stops/{identity}/issue', { body: { reasons, description: description.trim() }, params: { path: entity(slug, stopId), header: mutation() } })),
  reportReasons: async (slug: string) => unwrap(await client.GET('/api/v1/companies/{slug}/driver/report-reasons', { params: { path: company(slug) } })),
  uploadEvidence: async (slug: string, stopId: string, kind: 'PHOTO' | 'SIGNATURE', content: string, mediaType: 'image/png' | 'image/jpeg') => unwrap(await client.POST('/api/v1/companies/{slug}/driver/stops/{identity}/evidence', { body: { kind, captured_at: new Date().toISOString(), content_base64: content, media_type: mediaType }, params: { path: entity(slug, stopId), header: mutation() } })),
  updateOwnShipper: async (slug: string, data: components['schemas']['ShipperProfileUpdate']) => unwrap(await client.PATCH('/api/v1/companies/{slug}/shipper/profile', { body: data, params: { path: company(slug), header: mutation() } })),
  ownShipper: async (slug: string) => unwrap(await client.GET('/api/v1/companies/{slug}/shipper/profile', { params: { path: company(slug) } })),
  carrierDrivers: async (slug: string) => unwrap(await client.GET('/api/v1/companies/{slug}/shipper/drivers', { params: { path: company(slug) } })),
  createCarrierDriver: async (slug: string, data: DriverInput) => unwrap(await client.POST('/api/v1/companies/{slug}/shipper/drivers', { body: data, params: { path: company(slug), header: mutation() } })),
  updateCarrierDriver: async (slug: string, driver: Driver, data: DriverInput) => unwrap(await client.PUT('/api/v1/companies/{slug}/shipper/drivers/{identity}', { body: { version: driver.version, data }, params: { path: entity(slug, driver.id), header: mutation() } })),
  updateCarrierVehicle: async (slug: string, vehicle: Vehicle, data: VehicleInput) => unwrap(await client.PUT('/api/v1/companies/{slug}/shipper/vehicles/{identity}', { body: { version: vehicle.version, data }, params: { path: entity(slug, vehicle.id), header: mutation() } })),
  carrierVehicles: async (slug: string) => unwrap(await client.GET('/api/v1/companies/{slug}/shipper/vehicles', { params: { path: company(slug) } })),
  createCarrierVehicle: async (slug: string, data: VehicleInput) => unwrap(await client.POST('/api/v1/companies/{slug}/shipper/vehicles', { body: data, params: { path: company(slug), header: mutation() } })),
  carrierVehicleTypes: async (slug: string) => unwrap(await client.GET('/api/v1/companies/{slug}/shipper/vehicle-types', { params: { path: company(slug) } })) as { id: string; name: string }[],
  bookingPreferences: async (slug: string) => unwrap(await client.GET('/api/v1/companies/{slug}/booking-preferences', { params: { path: company(slug) } })),
  bookingDrivers: async (slug: string) => unwrap(await client.GET('/api/v1/companies/{slug}/booking-drivers', { params: { path: company(slug) } })),
  bookingOptions: async (slug: string) => unwrap(await client.GET('/api/v1/companies/{slug}/booking-options', { params: { path: company(slug) } })),
  shippers: async (slug: string, after?: string) => unwrap(await client.GET('/api/v1/companies/{slug}/shippers', { params: { path: company(slug), query: { limit: 200, after } } })),
  createShipper: async (slug: string, data: ShipperInput) => unwrap(await client.POST('/api/v1/companies/{slug}/shippers', { body: data, params: { path: company(slug), header: mutation() } })),
  updateShipper: async (slug: string, shipper: Shipper, data: ShipperInput, status?: 'ACTIVE' | 'ON_HOLD' | 'INACTIVE') => unwrap(await client.PUT('/api/v1/companies/{slug}/shippers/{identity}', { body: { version: shipper.version, data, status }, params: { path: entity(slug, shipper.id), header: mutation() } })),
  archiveShipper: async (slug: string, shipper: Shipper) => unwrap(await client.POST('/api/v1/companies/{slug}/shippers/{identity}/archive', { body: { version: shipper.version }, params: { path: entity(slug, shipper.id), header: mutation() } })),
  changeShipperPassword: async (slug: string, identity: string, body: components['schemas']['DirectoryPasswordChange'], operationKey: string) => unwrap(await client.POST('/api/v1/companies/{slug}/shippers/{identity}/password', { body, params: { path: entity(slug, identity), header: { 'Idempotency-Key': operationKey } } })),
  drivers: async (slug: string, after?: string) => unwrap(await client.GET('/api/v1/companies/{slug}/drivers', { params: { path: company(slug), query: { limit: 200, after } } })),
  createDriver: async (slug: string, data: DriverInput) => unwrap(await client.POST('/api/v1/companies/{slug}/drivers', { body: data, params: { path: company(slug), header: mutation() } })),
  updateDriver: async (slug: string, driver: Driver, data: DriverInput, dutyStatus?: 'ON_DUTY' | 'OFF_DUTY') => unwrap(await client.PUT('/api/v1/companies/{slug}/drivers/{identity}', { body: { version: driver.version, data, duty_status: dutyStatus, expected_on_duty: dutyStatus ? driver.on_duty : undefined }, params: { path: entity(slug, driver.id), header: mutation() } })),
  archiveDriver: async (slug: string, driver: Driver) => unwrap(await client.POST('/api/v1/companies/{slug}/drivers/{identity}/archive', { body: { version: driver.version }, params: { path: entity(slug, driver.id), header: mutation() } })),
  changeDriverPassword: async (slug: string, identity: string, body: components['schemas']['DirectoryPasswordChange'], operationKey: string) => unwrap(await client.POST('/api/v1/companies/{slug}/drivers/{identity}/password', { body, params: { path: entity(slug, identity), header: { 'Idempotency-Key': operationKey } } })),
  vehicles: async (slug: string, after?: string) => unwrap(await client.GET('/api/v1/companies/{slug}/vehicles', { params: { path: company(slug), query: { limit: 200, after } } })),
  createVehicle: async (slug: string, data: VehicleInput) => unwrap(await client.POST('/api/v1/companies/{slug}/vehicles', { body: data, params: { path: company(slug), header: mutation() } })),
  updateVehicle: async (slug: string, vehicle: Vehicle, data: VehicleInput) => unwrap(await client.PUT('/api/v1/companies/{slug}/vehicles/{identity}', { body: { version: vehicle.version, data }, params: { path: entity(slug, vehicle.id), header: mutation() } })),
  archiveVehicle: async (slug: string, vehicle: Vehicle) => unwrap(await client.POST('/api/v1/companies/{slug}/vehicles/{identity}/archive', { body: { version: vehicle.version }, params: { path: entity(slug, vehicle.id), header: mutation() } })),
  catalog: async (slug: string, after?: string) => unwrap(await client.GET('/api/v1/companies/{slug}/catalog', { params: { path: company(slug), query: { limit: 200, after } } })),
  createCatalog: async (slug: string, kind: 'SERVICE' | 'ACCESSORIAL' | 'VEHICLE_TYPE' | 'PACKAGE_TYPE', code: string, data: CatalogInput) => unwrap(await client.POST('/api/v1/companies/{slug}/catalog', { body: { kind, code, data }, params: { path: company(slug), header: mutation() } })),
  updateCatalog: async (slug: string, item: CatalogItem, data: CatalogInput) => unwrap(await client.PUT('/api/v1/companies/{slug}/catalog/{identity}', { body: { version: item.version, data }, params: { path: entity(slug, item.id), header: mutation() } })),
  deleteCatalog: async (slug: string, item: CatalogItem) => unwrap(await client.DELETE('/api/v1/companies/{slug}/catalog/{identity}', { body: { version: item.version }, params: { path: entity(slug, item.id), header: mutation() } })),
  rates: async (slug: string, after?: string) => unwrap(await client.GET('/api/v1/companies/{slug}/rate-cards', { params: { path: company(slug), query: { limit: 200, after } } })),
  createRate: async (slug: string, code: string, data: RateInput, isDefault: boolean) => unwrap(await client.POST('/api/v1/companies/{slug}/rate-cards', { body: { code, data, is_default: isDefault }, params: { path: company(slug), header: mutation() } })),
  updateRate: async (slug: string, rate: RateCard, data: RateInput, isDefault: boolean, active = true) => unwrap(await client.PUT('/api/v1/companies/{slug}/rate-cards/{identity}', { body: { version: rate.version, data, is_default: isDefault, active }, params: { path: entity(slug, rate.id), header: mutation() } })),
  archiveRate: async (slug: string, rate: RateCard) => unwrap(await client.POST('/api/v1/companies/{slug}/rate-cards/{identity}/archive', { body: { version: rate.version }, params: { path: entity(slug, rate.id), header: mutation() } })),
  routes: async (slug: string, after?: string) => unwrap(await client.GET('/api/v1/companies/{slug}/routes', { params: { path: company(slug), query: { limit: 100, after } } })),
  preview: async (slug: string, booking: Booking) => unwrap(await client.POST('/api/v1/companies/{slug}/pricing/preview', { body: booking, params: { path: company(slug) } })),
  createQuote: async (slug: string, booking: Booking) => unwrap(await client.POST('/api/v1/companies/{slug}/quotes', { body: booking, params: { path: company(slug), header: mutation() } })),
  sendQuote: async (slug: string, quote: Quote, recipient: string) => unwrap(await client.POST('/api/v1/companies/{slug}/quotes/{identity}/send', { body: { version: quote.version, recipient }, params: { path: entity(slug, quote.id), header: mutation() } })),
  orderTracking: async (slug: string, identity: string) => unwrap(await client.GET('/api/v1/companies/{slug}/orders/{identity}/tracking', { params: { path: entity(slug, identity) } })),
  deliveryProof: async (slug: string, identity: string) => unwrap(await client.GET('/api/v1/companies/{slug}/orders/{identity}/delivery-proof', { params: { path: entity(slug, identity) } })),
  progressUpdates: async (slug: string, identity: string) => unwrap(await client.GET('/api/v1/companies/{slug}/orders/{identity}/progress-updates', { params: { path: entity(slug, identity) } })),
  orderRoadPath: async (slug: string, identity: string) => unwrap(await client.GET('/api/v1/companies/{slug}/orders/{identity}/road-path', { params: { path: entity(slug, identity) } })),
  routeRoadPath: async (slug: string, identity: string) => unwrap(await client.GET('/api/v1/companies/{slug}/routes/{identity}/road-path', { params: { path: entity(slug, identity) } })),
  getOrder: async (slug: string, identity: string) => unwrap(await client.GET('/api/v1/companies/{slug}/orders/{identity}', { params: { path: entity(slug, identity) } })),
  createOrder: async (slug: string, booking: Booking) => unwrap(await client.POST('/api/v1/companies/{slug}/orders', { body: booking, params: { path: company(slug), header: mutation() } })),
  updateOrder: async (slug: string, order: Order, booking: Booking) => unwrap(await client.PUT('/api/v1/companies/{slug}/orders/{identity}', { body: { version: order.version, booking }, params: { path: entity(slug, order.id), header: mutation() } })),
  assignOrder: async (slug: string, order: Order, driverId: string, vehicleId: string, route?: components['schemas']['RouteView']) => unwrap(await client.POST('/api/v1/companies/{slug}/orders/{identity}/assign', { body: { allow_live: route?.status === 'IN_PROGRESS', version: order.version, driver_id: driverId, vehicle_id: vehicleId, planned_at: route?.planned_at ?? order.scheduled_at, route_id: route?.id ?? null, route_version: route?.version ?? null }, params: { path: entity(slug, order.id), header: mutation() } })),
  dispatchSuggestion: async (slug: string, orderId: string, refresh = false) => unwrap(await client.POST('/api/v1/companies/{slug}/orders/{identity}/dispatch-suggestions', { params: { path: entity(slug, orderId), query: { refresh } } })),
  /** Proposes the best driver for each of today's New Orders (MANUAL batch planning); nothing is assigned until approved. */
  dispatchPlan: async (slug: string) => unwrap(await client.POST('/api/v1/companies/{slug}/dispatch-plan', { params: { path: company(slug) } })),
  approveDispatch: async (slug: string, decision: DispatchDecision, driverId: string) => unwrap(await client.POST('/api/v1/companies/{slug}/dispatch-decisions/{identity}/approve', { body: { version: decision.version, driver_id: driverId }, params: { path: entity(slug, decision.id), header: { 'Idempotency-Key': `da-${decision.id.replaceAll('-', '')}-${driverId.replaceAll('-', '')}` } } })),
  /** Marks a freight load's rate con, BOL or POD received, or missing again. */
  carrierDocuments: async (slug: string, carrierId: string) => unwrap(await client.GET('/api/v1/companies/{slug}/shippers/{identity}/documents', { params: { path: entity(slug, carrierId) } })),
  uploadCarrierDocument: async (slug: string, carrierId: string, body: CarrierDocumentInput) => unwrap(await client.POST('/api/v1/companies/{slug}/shippers/{identity}/documents', { body, params: { path: entity(slug, carrierId), header: mutation() } })),
  deleteCarrierDocument: async (slug: string, document: { id: string; version: number }) => unwrap(await client.DELETE('/api/v1/companies/{slug}/carrier-documents/{identity}', { body: { version: document.version }, params: { path: entity(slug, document.id), header: mutation() } })),
  /** Same-origin link; the session cookie authorizes it, and the browser shows PDFs and images inline. */
  carrierDocumentUrl: (slug: string, id: string) => `/api/v1/companies/${slug}/carrier-documents/${id}/file`,
  ownCarrierDocuments: async (slug: string) => unwrap(await client.GET('/api/v1/companies/{slug}/shipper/documents', { params: { path: { slug } } })),
  uploadOwnCarrierDocument: async (slug: string, body: CarrierDocumentInput) => unwrap(await client.POST('/api/v1/companies/{slug}/shipper/documents', { body, params: { path: { slug }, header: mutation() } })),
  ownCarrierDocumentUrl: (slug: string, id: string) => `/api/v1/companies/${slug}/shipper/documents/${id}/file`,
  ownFeeInvoices: async (slug: string) => unwrap(await client.GET('/api/v1/companies/{slug}/shipper/fee-invoices', { params: { path: { slug } } })),
  feeInvoices: async (slug: string) => unwrap(await client.GET('/api/v1/companies/{slug}/fee-invoices', { params: { path: { slug } } })),
  sendFeeInvoice: async (slug: string, carrierId: string, weekStart: string) => unwrap(await client.POST('/api/v1/companies/{slug}/fee-invoices', { body: { carrier_id: carrierId, week_start: weekStart }, params: { path: { slug }, header: mutation() } })),
  markFeeInvoicePaid: async (slug: string, invoice: { id: string; version: number }, paid: boolean) => unwrap(await client.POST('/api/v1/companies/{slug}/fee-invoices/{identity}/paid', { body: { version: invoice.version, paid }, params: { path: entity(slug, invoice.id), header: mutation() } })),
  cancelFeeInvoice: async (slug: string, invoice: { id: string; version: number }) => unwrap(await client.DELETE('/api/v1/companies/{slug}/fee-invoices/{identity}', { body: { version: invoice.version }, params: { path: entity(slug, invoice.id), header: mutation() } })),
  markPaper: async (slug: string, order: { id: string; version: number }, paper: 'rate_con' | 'bol' | 'pod', received: boolean) => unwrap(await client.POST('/api/v1/companies/{slug}/orders/{identity}/papers', { body: { version: order.version, paper, received }, params: { path: entity(slug, order.id), header: mutation() } })),
  cancelOrder: async (slug: string, order: Order) => unwrap(await client.POST('/api/v1/companies/{slug}/orders/{identity}/cancel', { body: { version: order.version }, params: { path: entity(slug, order.id), header: mutation() } })),
  completeOrder: async (slug: string, order: Order, outcome: 'DELIVERED' | 'NOT_DELIVERED' = 'DELIVERED') => unwrap(await client.POST('/api/v1/companies/{slug}/orders/{identity}/complete', { body: { version: order.version, outcome }, params: { path: entity(slug, order.id), header: mutation() } })),
  /** Waives or charges one stop's Extra time on a completed Order; the API reprices it and keeps the previous price. */
  decideExtraTime: async (slug: string, order: { id: string; version: number }, stopId: string, charge: boolean) => unwrap(await client.POST('/api/v1/companies/{slug}/orders/{identity}/extra-time', { body: { version: order.version, stop_id: stopId, charge }, params: { path: entity(slug, order.id), header: mutation() } })),
  /** The Order's unresolved reports; completing the Order resolves them. */
  openIssues: async (slug: string, orderId: string) => unwrap(await client.GET('/api/v1/companies/{slug}/issues', { params: { path: company(slug), query: { order_id: orderId, resolved: false, limit: 100 } } })),
  /** Closes a reported issue with the dispatcher's note; an order whose stops are all done completes with it. */
  resolveIssue: async (slug: string, issue: { id: string; version: number }, resolution: string) => unwrap(await client.POST('/api/v1/companies/{slug}/issues/{identity}/resolve', { body: { version: issue.version, resolution }, params: { path: entity(slug, issue.id), header: mutation() } })),
  /** Takes one Order off its planned route; the driver keeps the route's other Orders and an emptied route is released. */
  unassignOrder: async (slug: string, order: Order) => unwrap(await client.POST('/api/v1/companies/{slug}/orders/{identity}/unassign', { body: { version: order.version }, params: { path: entity(slug, order.id), header: mutation() } })),
  orders: async (slug: string, after?: string, archived = false) => unwrap(await client.GET('/api/v1/companies/{slug}/orders', { params: { path: company(slug), query: { limit: 200, after, archived } } })),
  restoreOrder: async (slug: string, order: Order) => unwrap(await client.POST('/api/v1/companies/{slug}/orders/{identity}/restore', { body: { version: order.version }, params: { path: entity(slug, order.id), header: mutation() } })),
  quotes: async (slug: string, after?: string) => unwrap(await client.GET('/api/v1/companies/{slug}/quotes', { params: { path: company(slug), query: { limit: 200, after } } })),
  driverActivity: async (slug: string, identity: string) => unwrap(await client.GET('/api/v1/companies/{slug}/drivers/{identity}/activity', { params: { path: entity(slug, identity) } })),
  tms: async (slug: string) => unwrap(await client.GET('/api/v1/companies/{slug}/integrations/tms', { params: { path: company(slug) } })),
  saveTms: async (slug: string, data: TmsInput) => unwrap(await client.PUT('/api/v1/companies/{slug}/integrations/tms', { body: data, params: { path: company(slug), header: mutation() } })),
  testTms: async (slug: string) => unwrap(await client.POST('/api/v1/companies/{slug}/integrations/tms/test', { params: { path: company(slug) } })),
  syncTms: async (slug: string) => unwrap(await client.POST('/api/v1/companies/{slug}/integrations/tms/sync', { params: { path: company(slug) } })),
  tmsInbox: async (slug: string) => unwrap(await client.GET('/api/v1/companies/{slug}/integrations/tms/inbox', { params: { path: company(slug), query: { status: 'open' } } })),
  retryTmsOrder: async (slug: string, id: string) => unwrap(await client.POST('/api/v1/companies/{slug}/integrations/tms/inbox/{identity}/retry', { params: { path: entity(slug, id), header: mutation() } })),
  apiKey: async (slug: string) => unwrap(await client.GET('/api/v1/companies/{slug}/integrations/api-key', { params: { path: company(slug) } })),
  createApiKey: async (slug: string) => unwrap(await client.POST('/api/v1/companies/{slug}/integrations/api-key', { params: { path: company(slug), header: mutation() } })),
  apiWebhook: async (slug: string) => unwrap(await client.GET('/api/v1/companies/{slug}/integrations/webhooks', { params: { path: company(slug) } })),
  saveApiWebhook: async (slug: string, data: ApiWebhookInput) => unwrap(await client.PUT('/api/v1/companies/{slug}/integrations/webhooks', { body: data, params: { path: company(slug), header: mutation() } })),
  dismissTmsOrder: async (slug: string, id: string) => unwrap(await client.POST('/api/v1/companies/{slug}/integrations/tms/inbox/{identity}/dismiss', { params: { path: entity(slug, id), header: mutation() } })),
  mailbox: async (slug: string) => unwrap(await client.GET('/api/v1/companies/{slug}/email-intake/mailbox', { params: { path: company(slug) } })),
  saveMailbox: async (slug: string, data: MailboxInput) => unwrap(await client.PUT('/api/v1/companies/{slug}/email-intake/mailbox', { body: data, params: { path: company(slug), header: mutation() } })),
  mailboxSignIn: async (slug: string, provider: 'microsoft' | 'google') => unwrap(await client.POST('/api/v1/companies/{slug}/email-intake/mailbox/sign-in/{provider}', { params: { path: { ...company(slug), provider } } })),
  testMailbox: async (slug: string, data: Pick<MailboxInput, 'host' | 'port' | 'username' | 'password' | 'folder' | 'smtp_host' | 'smtp_port'>) => unwrap(await client.POST('/api/v1/companies/{slug}/email-intake/mailbox/test', { body: data, params: { path: company(slug) } })),
  emailIntakes: async (slug: string, status?: EmailIntakeStatus[]) => unwrap(await client.GET('/api/v1/companies/{slug}/email-intake/messages', { params: { path: company(slug), query: { status, limit: 200 } } })),
  importOrders: async (slug: string, data: { shipper_id: string; filename: string; content_base64: string }) => unwrap(await client.POST('/api/v1/companies/{slug}/email-intake/import', { body: data, params: { path: company(slug), header: mutation() } })),
  emailIntake: async (slug: string, identity: string) => unwrap(await client.GET('/api/v1/companies/{slug}/email-intake/messages/{identity}', { params: { path: entity(slug, identity) } })),
  orderEmail: async (slug: string, orderId: string) => unwrap(await client.GET('/api/v1/companies/{slug}/email-intake/orders/{identity}', { params: { path: entity(slug, orderId) } })),
  saveEmailDraft: async (slug: string, row: { id: string; version: number }, draft: DraftBooking) => unwrap(await client.PUT('/api/v1/companies/{slug}/email-intake/messages/{identity}/draft', { body: { version: row.version, draft }, params: { path: entity(slug, row.id), header: mutation() } })),
  requestEmailDraftDetails: async (slug: string, row: { id: string; version: number }) => unwrap(await client.POST('/api/v1/companies/{slug}/email-intake/messages/{identity}/request-details', { body: { version: row.version }, params: { path: entity(slug, row.id), header: mutation() } })),
  shipperDraft: async (slug: string, identity: string) => unwrap(await client.GET('/api/v1/companies/{slug}/email-intake/drafts/{identity}', { params: { path: entity(slug, identity) } })),
  submitShipperDraft: async (slug: string, row: { id: string; version: number }, draft: DraftShipment, key: string) => unwrap(await client.POST('/api/v1/companies/{slug}/email-intake/drafts/{identity}/submit', { body: { version: row.version, draft }, params: { path: entity(slug, row.id), header: { 'Idempotency-Key': key } } })),
  discardEmailIntake: async (slug: string, row: EmailIntake) => unwrap(await client.POST('/api/v1/companies/{slug}/email-intake/messages/{identity}/discard', { body: { version: row.version }, params: { path: entity(slug, row.id), header: mutation() } })),
  retryEmailIntake: async (slug: string, row: EmailIntake) => unwrap(await client.POST('/api/v1/companies/{slug}/email-intake/messages/{identity}/retry', { body: { version: row.version }, params: { path: entity(slug, row.id), header: mutation() } })),
  linkEmailIntakeShipper: async (slug: string, row: EmailIntake, shipperId: string) => unwrap(await client.POST('/api/v1/companies/{slug}/email-intake/messages/{identity}/shipper', { body: { version: row.version, shipper_id: shipperId }, params: { path: entity(slug, row.id), header: mutation() } })),
  createOrderFromEmail: async (slug: string, row: { id: string; version: number }, booking: Booking) => unwrap(await client.POST('/api/v1/companies/{slug}/email-intake/messages/{identity}/order', { body: { version: row.version, booking }, params: { path: entity(slug, row.id), header: mutation() } })),
  orderAttention: async (slug: string) => unwrap(await client.GET('/api/v1/companies/{slug}/order-attention', { params: { path: company(slug) } })),
  monitor: async (slug: string) => unwrap(await client.GET('/api/v1/companies/{slug}/monitor', { params: { path: company(slug) } })),
  activity: async (slug: string, before?: string) => unwrap(await client.GET('/api/v1/companies/{slug}/activity', { params: { path: company(slug), query: { before, limit: 30 } } })),
  analytics: async (slug: string, start?: string, end?: string) => unwrap(await client.GET('/api/v1/companies/{slug}/analytics', { params: { path: company(slug), query: { date_from: start, date_to: end } } })),
};

async function allPages<T extends { id: string }>(page: (after?: string) => Promise<T[]>, pageSize = 200): Promise<T[]> {
  const rows: T[] = [];
  let after: string | undefined;
  for (;;) {
    const batch = await page(after);
    rows.push(...batch);
    if (batch.length < pageSize) return rows;
    const next = batch[batch.length - 1].id;
    if (next === after) throw new Error('The API did not advance to the next page.');
    after = next;
  }
}
export const allOperations = {
  driverRoutes: (slug: string) => allPages(after => operations.driverRoutes(slug, after), 100),
  shippers: (slug: string) => allPages(after => operations.shippers(slug, after)),
  drivers: (slug: string) => allPages(after => operations.drivers(slug, after)),
  vehicles: (slug: string) => allPages(after => operations.vehicles(slug, after)),
  catalog: (slug: string) => allPages(after => operations.catalog(slug, after)),
  rates: (slug: string) => allPages(after => operations.rates(slug, after)),
  routes: (slug: string) => allPages(after => operations.routes(slug, after), 100),
  orders: (slug: string) => allPages(after => operations.orders(slug, after)),
  archivedOrders: (slug: string) => allPages(after => operations.orders(slug, after, true)),
  quotes: (slug: string) => allPages(after => operations.quotes(slug, after)),
};
