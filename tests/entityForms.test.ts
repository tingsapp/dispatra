import { JSDOM } from 'jsdom';
import assert from 'node:assert/strict';
import { afterEach,test } from 'node:test';
import React from 'react';
const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost', pretendToBeVisual: true });
for (const name of ['window','document','navigator','HTMLElement','HTMLInputElement','Element','Node','Event','CustomEvent','MutationObserver','getComputedStyle','localStorage']) Object.defineProperty(globalThis,name,{configurable:true,writable:true,value:dom.window[name as keyof Window]});
HTMLElement.prototype.scrollIntoView=()=>{};
const {render: rawRender,screen,cleanup,within,waitFor}=await import('@testing-library/react');

const { QueryClient, QueryClientProvider } = await import('@tanstack/react-query');
const render = (ui: React.ReactElement) => rawRender(React.createElement(QueryClientProvider, { client: new QueryClient({ defaultOptions: { queries: { gcTime: 0 }, mutations: { gcTime: 0 } } }) }, ui));
const {default:userEvent}=await import('@testing-library/user-event');
const {DriverEditor}=await import('../src/components/entities/DriverEditor');
const {VehicleEditor}=await import('../src/components/entities/VehicleEditor');
const {JobsPage}=await import('../src/pages/JobsPage');
const {CustomersPage}=await import('../src/pages/CustomersPage');
const {OrderDossierSections}=await import('../src/components/orders/OrderDossierSections');
const {INITIAL_DRIVERS}=await import('./fixtures/mockData');
const {normalizeDriver}=await import('../src/lib/driverStorage');
const {driverToUi,driverFromUi}=await import('../src/operations/adapters');
const {validateDriver,validateVehicle}=await import('../src/domain/validation');
const {loadSimplePricingConfig}=await import('../src/lib/simplePricingStorage');
const {loadVehicles}=await import('../src/lib/vehicleStorage');
const {loadCustomers}=await import('../src/lib/customerStorage');
const {loadPricingContext,createDefaultOrderInput,priceOrder}=await import('./fixtures/orderInput');
afterEach(()=>{cleanup();localStorage.clear();});
test('new drivers get the next background driver number; the form has no number field', async()=>{
  const { nextDriverNumber } = await import('../src/lib/driverStorage');
  const existing=INITIAL_DRIVERS.map(d=>normalizeDriver(d));
  assert.equal(nextDriverNumber(existing),'D32'); assert.equal(nextDriverNumber([]),'D01');
  const user=userEvent.setup({document}); let saved:any;
  render(React.createElement(DriverEditor,{drivers:existing,onSave:d=>saved=d,onCancel:()=>{}}));
  assert.equal(screen.queryByLabelText(/Driver number/),null); assert.equal(screen.queryByLabelText('Maximum Active Orders'),null);
  assert.equal(screen.queryByLabelText(/Service areas/),null);
  assert.equal(screen.queryByRole('button',{name:/^Shift start date:/}),null);
  assert.equal(screen.queryByRole('button',{name:/^Shift end date:/}),null);
  assert.equal(screen.queryByLabelText('Maximum route work (minutes)'),null);
  assert.equal(screen.queryByText('Dispatch availability'),null);
  const dg=screen.getByRole('checkbox',{name:/Certified for dangerous goods/}) as HTMLInputElement;
  assert.equal(dg.checked,false);
  const address=screen.getByRole('combobox',{name:'Address'}) as HTMLInputElement; assert.equal(address.required,true);
  await user.type(screen.getByLabelText('Driver name'),'New Driver'); await user.type(screen.getByLabelText('Phone'),'604-555-0199'); await user.type(screen.getByLabelText('Email'),'driver@example.ca');
  await user.click(screen.getByRole('button',{name:'Save driver'}));
  assert.equal(saved,undefined); assert.equal(address.checkValidity(),false);
  await user.type(address,'100 Main St, Vancouver, BC V6A 2S5');
  await user.click(dg);
  await user.click(screen.getByRole('button',{name:'Save driver'}));
  assert.ok(saved,'driver saved'); assert.equal(saved.address,'100 Main St, Vancouver, BC V6A 2S5'); assert.equal(saved.driverNumber,'D32'); assert.equal(saved.id,'D32'); assert.equal(saved.maxActiveOrders,undefined);
  assert.deepEqual(saved.skills,['DG']); assert.deepEqual(driverFromUi(saved).qualifications,['DG']);
  const payload=driverFromUi(saved);
  assert.equal(saved.maximumWorkMinutes,480);
  assert.equal('shift_start' in payload,false); assert.equal(payload.maximum_work_minutes,480);
});
test('driver form has no employment, payout or earnings fields and keeps the saved employment', async()=>{
  const user=userEvent.setup({document}); let saved:any;
  const driver=normalizeDriver({...INITIAL_DRIVERS[0],employmentType:'CONTRACTOR',currentVehicleId:null,email:'driver@example.ca',address:'100 Main St, Vancouver, BC V6A 2S5'});
  render(React.createElement(DriverEditor,{driver,drivers:[driver],onSave:d=>saved=d,onCancel:()=>{}}));
  assert.equal(screen.queryByRole('combobox',{name:'Employment'}),null); assert.equal(screen.queryByRole('heading',{name:'Payout terms'}),null); assert.equal(screen.queryByLabelText(/Driver share/),null);
  await user.click(screen.getByRole('button',{name:'Save driver'}));
  assert.equal(saved.employmentType,'CONTRACTOR'); assert.equal('revenueSharePercent' in saved,false);
});
test('driver form: contact and assignment edits keep the work limit without scheduling controls', async()=>{
  const user=userEvent.setup({document}); let saved:any;
  const driver=normalizeDriver({...INITIAL_DRIVERS[0],employmentType:'CONTRACTOR',maximumWorkMinutes:420,currentVehicleId:null,serviceAreaIds:['Vancouver','Burnaby'],skills:['Furniture','DG']});
  render(React.createElement(DriverEditor,{driver,drivers:[driver],onSave:d=>saved=d,onCancel:()=>{}}));
  const dg=screen.getByRole('checkbox',{name:/Certified for dangerous goods/}) as HTMLInputElement;
  assert.equal(dg.checked,true); await user.click(dg);
  await user.clear(screen.getByLabelText('Email')); await user.type(screen.getByLabelText('Email'),'driver@example.test');
  assert.equal(screen.queryByLabelText(/Service areas/),null);
  await user.type(screen.getByRole('combobox',{name:'Address'}),'200 Broadway, Vancouver, BC V5Y 1V4');
  for (const gone of ['Work','Shift starts','Shift ends','Licence class','Qualifications, availability & notes','Current vehicle','Skills (comma separated)']) assert.equal(screen.queryByText(gone),null,gone);
  assert.equal(document.querySelector('details'),null);
  await user.click(screen.getByRole('button',{name:'Attached vehicle'})); const options=screen.getAllByRole('menuitem'); assert.equal(options[0].textContent,'None yet'); await user.click(options[1]);
  await user.click(screen.getByRole('button',{name:'Save driver'}));
  assert.equal(saved.email,'driver@example.test'); assert.equal(saved.address,'200 Broadway, Vancouver, BC V5Y 1V4'); assert.equal(saved.employmentType,'CONTRACTOR'); assert.ok(saved.currentVehicleId); assert.deepEqual(saved.serviceAreaIds,['Vancouver','Burnaby']); assert.equal(saved.dutyStatus,driver.dutyStatus);
  assert.deepEqual(saved.skills,['Furniture']); assert.deepEqual(driverFromUi(saved).qualifications,['Furniture']);
  assert.equal(screen.queryByText('Dispatch availability'),null);
  const payload=driverFromUi(saved);
  assert.equal('shift_start' in payload,false); assert.equal(payload.maximum_work_minutes,420);
  assert.equal(normalizeDriver({...INITIAL_DRIVERS[0],employmentType:'TEMPORARY'} as any).employmentType,'EMPLOYEE');
});
test('driver vehicle menu registers and selects a vehicle without losing the new driver draft', async()=>{
  const {DriversPage}=await import('../src/pages/DriversPage');
  const {bindDriverVehicle}=await import('../src/lib/driverStorage'); const {loadVehicles}=await import('../src/lib/vehicleStorage');
  const user=userEvent.setup({document}); let saved:any;
  render(React.createElement(DriversPage,{drivers:[],jobs:[],onSelectDriver:()=>{},onUpdateDriver:()=>{},onCreateDriver:d=>{bindDriverVehicle(d);saved=d;},onNotification:()=>{}}));
  await user.click(screen.getByRole('button',{name:'Add driver'}));
  await user.type(screen.getByLabelText('Driver name'),'New Driver'); await user.type(screen.getByLabelText('Phone'),'604-555-0199'); await user.type(screen.getByLabelText('Email'),'driver@example.ca');
  await user.type(screen.getByRole('combobox',{name:'Address'}),'100 Main St, Vancouver, BC V6A 2S5');
  assert.equal(screen.queryByLabelText('Maximum Active Orders'),null);
  await user.click(screen.getByRole('button',{name:'Attached vehicle'}));
  const menuItems=screen.getAllByRole('menuitem'); assert.equal(menuItems[0].textContent,'Register new vehicle');
  await user.click(menuItems[0]); assert.ok(screen.getByRole('heading',{name:'Register vehicle'}));
  await user.type(screen.getByRole('combobox',{name:'Start and return address'}),'123 Main St, Vancouver, BC V5Y 1V4');
  await user.type(screen.getByLabelText('Unit number'),'V99'); await user.type(screen.getByLabelText('Licence plate'),'TEST-99');
  await user.click(screen.getByRole('combobox',{name:'Vehicle type'})); await user.click(screen.getByRole('option',{name:loadSimplePricingConfig().vehicles.find(type=>type.active)!.name}));
  for (const [label,value] of [['Box length (in)','100'],['Box width (in)','60'],['Box height (in)','60']]) await user.type(screen.getByLabelText(label),value);
  await user.click(screen.getByRole('button',{name:'Save vehicle'}));
  assert.equal(screen.queryByRole('heading',{name:'Register vehicle'}),null);
  assert.match(screen.getByRole('button',{name:'Attached vehicle'}).textContent!,/V99.*TEST-99/);
  assert.equal((screen.getByLabelText('Driver name') as HTMLInputElement).value,'New Driver');
  await user.click(screen.getByRole('button',{name:'Save driver'}));
  assert.ok(saved); assert.equal(saved.maxActiveOrders,undefined); assert.equal(saved.currentVehicleId,loadVehicles().find(v=>v.unitNumber==='V99')?.id);
  assert.equal(loadVehicles().find(v=>v.unitNumber==='V99')?.currentDriverId,saved.id);
});

test('Shipper form saves one complete warehouse address with no Service Area input', async()=>{
  const user=userEvent.setup({document});
  const {saveDrivers}=await import('../src/lib/driverStorage'); saveDrivers(INITIAL_DRIVERS);
  render(React.createElement(CustomersPage,{}));
  await user.click(screen.getByRole('button',{name:'New carrier'}));
  assert.equal(screen.queryByLabelText('Service Area'),null);
  assert.equal(screen.queryByRole('switch',{name:'Email order updates'}),null);
  assert.equal(screen.queryByText('Credit card'),null); assert.equal(screen.queryByRole('button',{name:'Add credit card'}),null);
  assert.equal(screen.queryByLabelText(/Card number|Expiry|CVC/i),null);
  const address=screen.getByLabelText('Warehouse address') as HTMLInputElement;
  assert.ok(address.closest('section')!.textContent!.includes('Default pickup address for this carrier’s orders.'));
  assert.ok(screen.getByRole('textbox',{name:'Carrier name'}));
  assert.ok(screen.getByRole('textbox',{name:'Company name'}));
  assert.equal(screen.queryByRole('textbox',{name:'Contact name'}),null);
  await user.type(screen.getByRole('textbox',{name:'Carrier name'}),'Warehouse Shipper');
  await user.type(screen.getByRole('textbox',{name:'Company name'}),'Warehouse Logistics Ltd');
  await user.type(address,'100 Main St, Vancouver, BC V6A 2S5');
  await user.type(screen.getByRole('textbox',{name:'Email'}),'warehouse@example.ca');
  await user.click(screen.getByRole('combobox',{name:'Assigned driver'}));
  await user.click(screen.getByRole('option',{name:new RegExp(INITIAL_DRIVERS[0].name)}));
  await user.click(screen.getByRole('button',{name:'Create carrier'}));
  const shipper=await waitFor(() => { const saved=loadCustomers().find(customer=>customer.name==='Warehouse Shipper'); assert.ok(saved); return saved; });
  assert.equal(shipper.address,'100 Main St, Vancouver, BC V6A 2S5');
  assert.equal(shipper.legalName,'Warehouse Logistics Ltd');
  assert.equal(shipper.contactName,'Warehouse Shipper');
  assert.equal(shipper.communicationPreferences?.email,true);
  const {customerToShipper}=await import('../src/operations/adapters');
  assert.equal(customerToShipper(shipper,undefined,{latitude:49.28,longitude:-123.1}).email_updates,true);
  assert.equal(shipper.city,'');
  assert.equal(shipper.assignedDriverId,INITIAL_DRIVERS[0].id);
  await user.click(within(screen.getByRole('row',{name:/Warehouse Shipper/})).getByTitle('Open details')).then(()=>user.click(screen.getByRole('button',{name:'Edit'}))).then(()=>screen.findByRole('dialog',{name:'Edit carrier'}));
  assert.match(screen.getByRole('combobox',{name:'Assigned driver'}).textContent!,new RegExp(INITIAL_DRIVERS[0].name));
  assert.equal(screen.queryByRole('switch',{name:'Email order updates'}),null);
  await user.click(screen.getByRole('button',{name:'Save changes'}));
  assert.equal(loadCustomers().find(c=>c.id===shipper.id)?.assignedDriverId,INITIAL_DRIVERS[0].id);
  await user.click(within(screen.getByRole('row',{name:/Warehouse Shipper/})).getByTitle('Open details')).then(()=>user.click(screen.getByRole('button',{name:'Edit'}))).then(()=>screen.findByRole('dialog',{name:'Edit carrier'}));
  await user.click(screen.getByRole('combobox',{name:'Assigned driver'}));
  await user.click(screen.getByRole('option',{name:'No assigned driver'}));
  await user.click(screen.getByRole('button',{name:'Save changes'}));
  assert.equal(loadCustomers().find(c=>c.id===shipper.id)?.assignedDriverId,null);
  assert.equal(shipper.addresses?.find(item=>item.id===`${shipper.id}-primary`)?.address,shipper.address);
  await user.click(screen.getByRole('button',{name:'New carrier'}));
  await user.click(screen.getByRole('combobox',{name:'Carrier type'}));
  await user.click(screen.getByRole('option',{name:'Individual'}));
  assert.ok(screen.getByRole('textbox',{name:'Carrier name'}));
  assert.equal(screen.queryByRole('textbox',{name:'Company name'}),null);
  await user.type(screen.getByRole('textbox',{name:'Carrier name'}),'Alex Morgan');
  await user.type(screen.getByRole('textbox',{name:'Email'}),'alex@example.ca');
  await user.click(screen.getByRole('button',{name:'Create carrier'}));
  const individual=loadCustomers().find(customer=>customer.name==='Alex Morgan')!;
  assert.equal(individual.customerType,'INDIVIDUAL');
  assert.equal(individual.legalName,'Alex Morgan');
  assert.equal(individual.contactName,'Alex Morgan');
  await user.click(within(screen.getByRole('row',{name:/Pacific Fresh Logistics/})).getByTitle('Open details')).then(()=>user.click(screen.getByRole('button',{name:'Edit'}))).then(()=>screen.findByRole('dialog',{name:'Edit carrier'}));
  assert.equal((screen.getByRole('textbox',{name:'Company name'}) as HTMLInputElement).value,'Pacific Fresh Logistics');
  assert.equal(screen.queryByRole('textbox',{name:'Contact name'}),null);
  await user.click(screen.getByRole('button',{name:'Save changes'}));
  assert.equal(loadCustomers().find(customer=>customer.id==='cust-1')?.contactName,'Elena Rostova');
});

test('vehicle form combines type pricing, required dimensions and equipment checkboxes', async()=>{
  const user=userEvent.setup({document}); let saved:any; let profile:any;
  const chosen=loadSimplePricingConfig().vehicles.find(type=>type.name==='Cube Van')!; const types=[chosen,chosen];
  render(React.createElement(VehicleEditor,{vehicles:[],onSave:(vehicle,details)=>{saved=vehicle;profile=details;},onCancel:()=>{}}));
  assert.equal(screen.queryByRole('heading',{name:'Outside dimensions & weight'}),null);
  assert.equal(screen.queryByRole('checkbox',{name:'Set truck routing measurements'}),null);
  await user.type(screen.getByRole('combobox',{name:'Start and return address'}),'123 Main St, Vancouver, BC V5Y 1V4');
  await user.type(screen.getByLabelText('Unit number'),'V99'); await user.type(screen.getByLabelText('Licence plate'),'TEST-99');
  assert.equal(screen.queryByRole('combobox',{name:'Record status'}),null); assert.equal(screen.queryByRole('combobox',{name:'Availability'}),null);
  await user.click(screen.getByRole('combobox',{name:'Vehicle type'})); await user.click(screen.getByRole('option',{name:types[1].name}));
  assert.equal(screen.queryByLabelText('Vehicle class name'),null);
  assert.equal(screen.queryByLabelText('Vehicle class description'),null);
  assert.ok(screen.getByLabelText('Description')); assert.equal(screen.queryByRole('checkbox',{name:'Refrigeration'}),null);
  for (const [label,cm] of [['Box length (in)',types[1].cargoLengthCm],['Box width (in)',types[1].cargoWidthCm],['Box height (in)',types[1].cargoHeightCm]] as const) { const input=screen.getByLabelText(label) as HTMLInputElement; assert.equal(Number(input.value),Number((cm!/2.54).toFixed(6))); await user.clear(input); }
  const maxStops=screen.getByRole('spinbutton',{name:'Maximum stops'}) as HTMLInputElement; assert.equal(maxStops.value,''); assert.equal(maxStops.placeholder,'No limit');
  await user.click(screen.getByRole('button',{name:'Save vehicle'})); assert.equal(saved,undefined);
  for (const [label,value] of [['Box length (in)','100'],['Box width (in)','60'],['Box height (in)','55']]) await user.type(screen.getByLabelText(label),value);
  await user.type(maxStops,'12');
  await user.click(screen.getByRole('checkbox',{name:'Liftgate'}));
  for (const label of ['Vehicle upgrade surcharge ($)', 'Surcharge is fuel-eligible', 'Requires commercial driver licence']) assert.equal(screen.queryByLabelText(label),null);
  assert.equal(screen.queryByLabelText('Running cost / km (internal)'),null);
  await user.type(screen.getByLabelText('Description'),'Reefer unit');
  await user.click(screen.getByRole('button',{name:'Save vehicle'}));
  assert.ok(saved); assert.equal(saved.vehicleTypeId,`fleet_${saved.id}`); assert.equal(saved.payloadCapacityKg,types[1].payloadCapacityKg);
  assert.equal(saved.palletCapacity,types[1].palletCapacity); assert.equal(saved.maxStops,12); assert.equal(saved.notes,'Reefer unit'); assert.equal(saved.hasLiftgate,true); assert.equal(saved.hasReefer,false);
  assert.match(validateVehicle({...saved,maxStops:0},[]).join(' '),/Maximum stops/);
  assert.match(validateVehicle({...saved,maxStops:1.5},[]).join(' '),/Maximum stops/);
  assert.equal(profile.type.name,types[1].name); assert.equal(profile.type.description,types[1].description);
  assert.equal(profile.type.baseSurcharge,types[1].baseSurcharge); assert.equal(profile.type.fuelEligible,types[1].fuelEligible); assert.equal(profile.type.requiresCommercialLicense,types[1].requiresCommercialLicense); assert.equal(profile.costPerKm,(await import('../src/lib/billingStorage')).loadBillingConfig().operatingCost.costPerKmByVehicleId[types[1].id]??null); assert.equal(Math.round(saved.cargoLengthCm),254);
  const {saveVehicleProfile}=await import('../src/lib/vehicleStorage'); saveVehicleProfile(saved,profile,[]); assert.equal(loadVehicles()[0].maxStops,12);
});

test('order details identify email, shipper, dispatcher and external TMS origins with the TMS reference', async()=>{
  const {INITIAL_JOBS}=await import('./fixtures/mockData');
  const {OrderDetailsDialog}=await import('../src/components/orders/OrderDetailsDialog');
  const ctx=loadPricingContext();
  for (const [source,label] of [['EMAIL','Email'],['SHIPPER_PORTAL','Carrier created'],['DISPATCHER','Dispatcher created'],['IMPORT','External TMS']] as const) {
    const input={...createDefaultOrderInput(ctx),source,externalReference:source==='IMPORT'?'TMS-482':null};
    render(React.createElement(OrderDetailsDialog,{job:{...INITIAL_JOBS[0],creationSource:source,externalReference:input.externalReference ?? undefined,pricingInput:input},ctx,drivers:[],onClose:()=>{},onReassign:()=>{}}));
    assert.equal(screen.getByText('Order source').nextElementSibling?.textContent,label);
    assert.equal(screen.queryByText('Priority'),null);
    if (source==='IMPORT') assert.equal(screen.getByText('TMS reference number').nextElementSibling?.textContent,'TMS-482');
    else assert.equal(screen.queryByText('TMS reference number'),null);
    cleanup();
  }
  render(React.createElement(OrderDossierSections,{job:{...INITIAL_JOBS[0],pricingInput:{...createDefaultOrderInput(ctx),source:'IMPORT',externalReference:null}},ctx}));
  assert.equal(screen.getByText('TMS reference number').nextElementSibling?.textContent,'Not provided');
  cleanup();
  render(React.createElement(OrderDossierSections,{job:{...INITIAL_JOBS[0],pricingInput:undefined},ctx}));
  assert.equal(screen.getByText('Order source').nextElementSibling?.textContent,'Not recorded');
});

test('order origins use saved creation data and never infer TMS from prices or PO numbers', async()=>{
  const {INITIAL_JOBS}=await import('./fixtures/mockData');
  const {orderOrigin}=await import('../src/domain/orderOrigin');
  const input={...createDefaultOrderInput(loadPricingContext()),source:'DISPATCHER' as const,externalReference:'PO-77'};
  const job={...INITIAL_JOBS[0],creationSource:'IMPORT',externalReference:'  TMS-482  ',pricingInput:input};
  assert.deepEqual(orderOrigin(job),{label:'External TMS',tmsReference:'TMS-482'});
  assert.deepEqual(orderOrigin({...job,pricingInput:undefined}),{label:'External TMS',tmsReference:'TMS-482'});
  assert.deepEqual(orderOrigin({...job,externalReference:' '}),{label:'External TMS',tmsReference:'Not provided'});
  assert.deepEqual(orderOrigin({pricingInput:input}),{label:'Dispatcher created',tmsReference:null});
  assert.deepEqual(orderOrigin({...job,creationSource:'UNRECOGNIZED'}),{label:'Not recorded',tmsReference:null});
});

test('completed orders retain prices and have no invoice actions or status', async()=>{
  const {INITIAL_JOBS}=await import('./fixtures/mockData');
  const input=createDefaultOrderInput(loadPricingContext());
  const done={...INITIAL_JOBS[0],id:'done',jobNumber:'#900',status:'completed' as const,lifecycleStatus:'COMPLETED' as const,pricingInput:input};
  const user=userEvent.setup({document});
  render(React.createElement(JobsPage,{jobs:[done],drivers:[],onSelectJob:()=>{},onUpdateJob:()=>{},onNotification:()=>{}}));
  assert.ok(within(screen.getByText('#900').closest('tr')!).getByText('Delivered'));
  assert.equal(screen.queryByRole('button',{name:/invoice/i}),null);
  assert.equal(screen.queryByRole('option',{name:'Invoiced'}),null);
  await user.click(screen.getByText('#900'));
  assert.ok(screen.getByRole('heading',{level:1,name:'#900'}),'The load opens as a page, not a popup');
  assert.equal(screen.queryByRole('button',{name:/invoice|complete/i}),null);
  assert.ok(screen.getByRole('button',{name:'Edit'}),'Dispatchers may edit every Order except a cancelled one');
});
test('drivers and vehicles can be deleted after confirmation, but not while assigned or attached', async()=>{
  const {ConfirmDialogHost}=await import('../src/components/ui/ConfirmDialog');
  const {VehiclesPage}=await import('../src/pages/VehiclesPage'); const {DriversPage}=await import('../src/pages/DriversPage'); const {saveVehicles}=await import('../src/lib/vehicleStorage');
  const user=userEvent.setup({document}); const notices:string[]=[]; let deleted:any;
  const busy=normalizeDriver({...INITIAL_DRIVERS[0],currentVehicleId:null}); const idle=normalizeDriver({...INITIAL_DRIVERS[1],currentVehicleId:null});
  const job:any={id:'j1',jobNumber:'#1',assignedDriverId:busy.id,status:'assigned'};
  render(React.createElement(React.Fragment,null,React.createElement(ConfirmDialogHost),React.createElement(DriversPage,{drivers:[busy,idle],jobs:[job],onSelectDriver:()=>{},onUpdateDriver:()=>{},onCreateDriver:()=>{},onDeleteDriver:d=>deleted=d,onNotification:m=>notices.push(m)})));
  await user.click(screen.getByRole('button',{name:`Delete ${busy.name}`}));
  assert.equal(screen.queryByRole('alertdialog'),null); assert.match(notices.at(-1)!,/active order/); assert.equal(deleted,undefined);
  await user.click(screen.getByRole('button',{name:`Delete ${idle.name}`}));
  assert.ok(screen.getByRole('alertdialog')); await user.click(screen.getByRole('button',{name:'Delete driver'}));
  assert.equal(deleted?.id,idle.id); assert.match(notices.at(-1)!,/Removed driver/);
  cleanup();
  const fleet=loadVehicles(); const attached={...fleet[0],currentDriverId:busy.id,currentDriverName:busy.name}; const free={...fleet[1],currentDriverId:undefined,currentDriverName:undefined}; saveVehicles([attached,free]);
  render(React.createElement(React.Fragment,null,React.createElement(ConfirmDialogHost),React.createElement(VehiclesPage,{drivers:[busy],onNotification:m=>notices.push(m)})));
  await user.click(screen.getByRole('button',{name:`Delete ${attached.unitNumber}`}));
  assert.equal(screen.queryByRole('alertdialog'),null); assert.match(notices.at(-1)!,/is with/); assert.equal(loadVehicles().length,2);
  await user.click(screen.getByRole('button',{name:`Delete ${free.unitNumber}`}));
  await user.click(screen.getByRole('button',{name:'Delete vehicle'}));
  assert.deepEqual(loadVehicles().map(v=>v.id),[attached.id]); assert.equal(screen.queryByRole('button',{name:`Delete ${free.unitNumber}`}),null);
});
test('driver table opens complete details with a keyboard-accessible Details action', async()=>{
  const {DriversPage}=await import('../src/pages/DriversPage'); const user=userEvent.setup({document}); const driver=normalizeDriver({...INITIAL_DRIVERS[0],employmentType:'CONTRACTOR',currentVehicleId:null});
  render(React.createElement(DriversPage,{ drivers:[driver], jobs:[], onSelectDriver:()=>{}, onUpdateDriver:()=>{}, onCreateDriver:()=>{}, onNotification:()=>{} }));
  assert.ok(screen.getByRole('table',{name:'Drivers'})); assert.equal(screen.queryByTitle('Grid Cards View'),null);
  const details=screen.getByRole('button',{name:`Details for ${driver.name}`}); await user.click(details); assert.ok(screen.getByLabelText('Email')); assert.equal(screen.queryByLabelText('Maximum Active Orders'),null); assert.equal(screen.queryByRole('heading',{name:'Payout terms'}),null); await user.keyboard('{Escape}'); assert.equal(screen.queryByLabelText('Email'),null); assert.equal(document.activeElement,details);
});
test('vehicle table opens the vehicle editor with status and equipment details', async()=>{
  const {VehiclesPage}=await import('../src/pages/VehiclesPage'); const vehicle=loadVehicles()[0]; const user=userEvent.setup({document});
  render(React.createElement(VehiclesPage,{ drivers:[], onNotification:()=>{} }));
  assert.ok(screen.getByRole('table',{name:'Vehicles'})); const details=screen.getByRole('button',{name:`Details for ${vehicle.unitNumber}`}); await user.click(details); assert.ok(screen.getByRole('combobox',{name:'Availability'})); assert.ok(screen.getByRole('checkbox',{name:'Liftgate'})); await user.keyboard('{Escape}'); assert.equal(screen.queryByRole('combobox',{name:'Availability'}),null); assert.equal(document.activeElement,details);
});

test('driver city parsing reads Canadian and US addresses', async()=>{
  const { cityFromAddress } = await import('../src/lib/driverCity');
  assert.equal(cityFromAddress('600 W 12th Ave, Vancouver, BC V5Z 1M9, Canada'), 'Vancouver');
  assert.equal(cityFromAddress('100 Washington Ave, Vancouver, WA 98660, USA'), 'Vancouver');
  assert.equal(cityFromAddress('1600 Pennsylvania Ave NW, Washington, DC 20500'), 'Washington');
});

test('editing a vehicle exposes status and re-derives capacity from its type', async () => {
  const user = userEvent.setup({ document }); let saved: any;
  const vehicle = loadVehicles()[0]; const type = loadSimplePricingConfig().vehicles.find(t => t.id === vehicle.vehicleTypeId)!;
  render(React.createElement(VehicleEditor, { vehicle: { ...vehicle, cargoLengthCm: 254, cargoWidthCm: 127, cargoHeightCm: 101.6, payloadCapacityKg: 1 }, vehicles: [vehicle], onSave: value => { saved = value; }, onCancel: () => {} }));
  assert.ok(screen.getByRole('combobox', { name: 'Record status' })); assert.ok(screen.getByRole('combobox', { name: 'Availability' }));
  assert.ok(screen.getByLabelText('Max payload'));
  await user.type(screen.getByRole('combobox',{name:'Start and return address'}),'123 Main St, Vancouver, BC V5Y 1V4');
  await user.click(screen.getByRole('button', { name: 'Save vehicle' }));
  assert.equal(saved.payloadCapacityKg, type.payloadCapacityKg);
});

test('vehicle lists and calculation totals display company units without mutating snapshots', async () => {
  const { loadBillingConfig, saveBillingConfig } = await import('../src/lib/billingStorage');
  const { VehicleTable } = await import('../src/components/entities/VehicleTable');
  const { PriceBreakdown } = await import('../src/components/pricing/PriceBreakdown');
  const { loadVehicles } = await import('../src/lib/vehicleStorage');
  const billing = loadBillingConfig(); Object.assign(billing.general, { weightUnit: 'lb', dimensionUnit: 'in', distanceUnit: 'mi' }); saveBillingConfig(billing);
  const vehicle = { ...loadVehicles()[0], payloadCapacityKg: 45.359237, maxStops: 12 };
  const list = render(React.createElement(VehicleTable, { vehicles: [vehicle], drivers: [], vehicleTypes: [], onDetails: () => {} }));
  assert.match(screen.getByRole('table', { name: 'Vehicles' }).textContent!, /100 lb/); assert.match(screen.getByRole('table', { name: 'Vehicles' }).textContent!, /12 stops max/); list.unmount();
  const ctx = loadPricingContext(); const input = createDefaultOrderInput(ctx); input.routeKm = 1.609344;
  Object.assign(input.packages[0], { quantity: 1, weightKg: 4.5359237, lengthCm: 2.54, widthCm: 2.54, heightCm: 2.54 });
  const snapshot = priceOrder(input, ctx); const before = structuredClone(snapshot);
  render(React.createElement(PriceBreakdown, { snapshot }));
  assert.equal(screen.queryByRole('button', { name: 'View calculation' }), null);
  assert.ok(screen.getByText('Charge Lines'));
  assert.deepEqual(snapshot, before);
});
test('Monitor driver details has Details and Orders tabs', async()=>{
  const {DetailModalDialog}=await import('../src/components/DetailModalDialog');
  const driver=normalizeDriver({...INITIAL_DRIVERS[0],employmentType:'CONTRACTOR',routeId:undefined});
  const done:any={id:'J-MONITOR',jobNumber:'#991',customerName:'Acme',pickupAddress:'1 A St, Vancouver',dropoffAddress:'2 B St, Burnaby',status:'completed',lifecycleStatus:'COMPLETED',completedAt:'2025-01-22T12:00:00Z',assignedDriverId:driver.id};
  let selected=''; const user=userEvent.setup({document});
  render(React.createElement(DetailModalDialog,{isOpen:true,type:'driver_detail',data:driver,jobs:[done],onClose:()=>{},onSelectJob:(n:string)=>selected=n,onActionNotification:()=>{}}));
  const activity=screen.getByRole('region',{name:'Activity'});
  assert.doesNotMatch(activity.textContent!,/Orders completed/); assert.doesNotMatch(document.body.textContent!,/earnings|share of/i);
  const profile=screen.getByRole('region',{name:'Driver profile'});
  assert.equal(within(profile).queryByText('Employment'),null);
  for (const mock of ['HOS Remaining','Rating & Score','Speed & Heading','License Class']) assert.equal(screen.queryByText(mock),null);
  await user.click(screen.getByRole('tab',{name:'Orders'}));
  await user.click(within(screen.getByRole('region',{name:'Driver orders'})).getByRole('button',{name:/View/}));
  assert.equal(selected,'#991');
});

test('live Driver edit reloads duty from the saved API status',()=>{
  const row = { id: 'driver-id', number: 'D01', name: 'Dana Driver', email: 'dana@example.ca', phone: '6045550102', active: true,
    on_duty: true, vehicle_id: null, address: { text: '123 Main, Vancouver, BC V5Y 1V4', city: 'Vancouver', province: 'BC', postal_code: 'V5Y 1V4', country: 'CA' },
    data: { employment: 'EMPLOYEE' }, location_permission: 'UNKNOWN', last_seen_at: null, created_at: new Date().toISOString() } as unknown as Parameters<typeof driverToUi>[0];
  assert.equal(driverToUi(row).dutyStatus, 'ON_DUTY');
  assert.equal(driverToUi(row).status, 'available');
  assert.equal(driverToUi({ ...row, on_duty: false }).dutyStatus, 'OFF_DUTY');
  assert.equal(driverToUi({ ...row, on_duty: false }).status, 'offline');
});

test('Monitor assignment shows off-duty movers with a reason and only assigns an available selection', async()=>{
  const { JobDetailPopover } = await import('../src/components/JobDetailPopover');
  const { INITIAL_JOBS } = await import('./fixtures/mockData');
  const off = normalizeDriver({ ...INITIAL_DRIVERS[0], id: 'off', driverNumber: 'DDD-1001', name: 'Off Duty Mover', dutyStatus: 'OFF_DUTY', status: 'offline', accountStatus: 'ACTIVE', currentVehicleId: 'vehicle-one' });
  const available = normalizeDriver({ ...INITIAL_DRIVERS[1], id: 'ready', driverNumber: 'DDD-1002', name: 'Available Mover', dutyStatus: 'ON_DUTY', status: 'available', accountStatus: 'ACTIVE', currentVehicleId: 'vehicle-two' });
  let assigned = '';
  render(React.createElement(JobDetailPopover, { job: { ...INITIAL_JOBS[0], lifecycleStatus: 'NEW' }, drivers: [off, available], showAssignDriver: true, showAiRecommendation: false, setShowAssignDriver: ()=>{}, setShowAiRecommendation: ()=>{}, onClose: ()=>{}, onAssignDriver: id=>{assigned=id;} }));
  const user = userEvent.setup({ document });
  assert.equal((screen.getByRole('button', { name: /DDD-1001/ }) as HTMLButtonElement).disabled, true);
  assert.match(screen.getByRole('button', { name: /DDD-1001/ }).textContent!, /Off duty/);
  const assign = screen.getByRole('button', { name: 'Reassign' }) as HTMLButtonElement;
  assert.equal(assign.disabled, true);
  await user.click(screen.getByRole('button', { name: /DDD-1002/ }));
  assert.equal(assign.disabled, false);
  await user.click(assign);
  assert.equal(assigned, 'ready');
});
test('Monitor allows an on-route driver to be selected for server-validated live insertion while preserving standing shipper restrictions', async()=>{
  const { JobDetailPopover } = await import('../src/components/JobDetailPopover');
  const { INITIAL_JOBS } = await import('./fixtures/mockData');
  const alex = normalizeDriver({ ...INITIAL_DRIVERS[0], id: 'alex', driverNumber: 'DZD-2009', name: 'Alex', dutyStatus: 'ON_DUTY', status: 'on_route', accountStatus: 'ACTIVE', currentVehicleId: 'alex-van' });
  const jordan = normalizeDriver({ ...INITIAL_DRIVERS[1], id: 'jordan', driverNumber: 'DZD-9480', name: 'Jordan', dutyStatus: 'ON_DUTY', status: 'available', accountStatus: 'ACTIVE', currentVehicleId: 'jordan-van' });
  const job = { ...INITIAL_JOBS[0], lifecycleStatus: 'NEW' as const, assignedDriverId: undefined, pricingInput: { ...createDefaultOrderInput(loadPricingContext()), requiredDriverId: 'alex', requiredDriverName: 'Alex' } };
  let selected = '';
  render(React.createElement(JobDetailPopover, { job, drivers: [alex, jordan], showAssignDriver: true, showAiRecommendation: false, setShowAssignDriver: ()=>{}, setShowAiRecommendation: ()=>{}, onClose: ()=>{}, onAssignDriver: id=>{ selected=id; } }));
  const user = userEvent.setup({ document });
  const alexButton = screen.getByRole('button', { name: /DZD-2009/ }) as HTMLButtonElement;
  const jordanButton = screen.getByRole('button', { name: /DZD-9480/ }) as HTMLButtonElement;
  assert.equal(alexButton.disabled, false);
  assert.match(alexButton.textContent!, /On route/);
  assert.equal(jordanButton.disabled, true);
  assert.match(jordanButton.textContent!, /Requires carrier/);
  await user.click(alexButton);
  await user.click(screen.getByRole('button', { name: 'Assign' }));
  assert.equal(selected, 'alex');
});
test('Monitor Assign driver offers Unassign for an assigned or started order, never an unassigned one', async()=>{
  const { JobDetailPopover } = await import('../src/components/JobDetailPopover');
  const { INITIAL_JOBS } = await import('./fixtures/mockData');
  const driver = normalizeDriver({ ...INITIAL_DRIVERS[0], id: 'xia', driverNumber: 'DDD-2693', name: 'Xia', dutyStatus: 'ON_DUTY', status: 'available', accountStatus: 'ACTIVE', currentVehicleId: 'van' });
  let unassigned = 0;
  const props = (lifecycleStatus: 'NEW' | 'ASSIGNED' | 'IN_PROGRESS', assignedDriverId?: string) => ({ job: { ...INITIAL_JOBS[0], lifecycleStatus, assignedDriverId }, drivers: [driver], showAssignDriver: true, showAiRecommendation: false, setShowAssignDriver: ()=>{}, setShowAiRecommendation: ()=>{}, onClose: ()=>{}, onAssignDriver: ()=>{}, onUnassignDriver: ()=>{ unassigned++; } });
  const view = render(React.createElement(JobDetailPopover, props('ASSIGNED', 'xia')));
  const user = userEvent.setup({ document });
  await user.click(screen.getByRole('button', { name: 'Unassign' }));
  assert.equal(unassigned, 1);
  view.rerender(React.createElement(JobDetailPopover, props('NEW')));
  assert.equal(screen.queryByRole('button', { name: 'Unassign' }), null, 'An unassigned order has nothing to unassign');
  view.rerender(React.createElement(JobDetailPopover, props('IN_PROGRESS', 'xia')));
  // An order not yet picked up can leave a route underway; the API refuses one already picked up.
  await user.click(screen.getByRole('button', { name: 'Unassign' }));
  assert.equal(unassigned, 2);
});
test('dispatcher completes an assigned order from order details after confirming', async()=>{
  const {MonitorOrderDetails}=await import('../src/components/orders/MonitorOrderDetails');
  const {ConfirmDialogHost}=await import('../src/components/ui/ConfirmDialog');
  const {INITIAL_JOBS}=await import('./fixtures/mockData');
  const ctx=loadPricingContext(); const input={...createDefaultOrderInput(ctx),routeKm:15,estimatedMinutes:40};
  const job:any={...INITIAL_JOBS[0],lifecycleStatus:'ASSIGNED',version:3,pricingInput:input,pricing:priceOrder(input,ctx)};
  const user=userEvent.setup({document}); let updated:any; const notices:string[]=[];
  function Host(){const [jobs,setJobs]=React.useState([job]);return React.createElement(React.Fragment,null,React.createElement(ConfirmDialogHost),
    React.createElement(MonitorOrderDetails,{job,jobs,drivers:[],onClose:()=>{},onEdit:()=>{},onUpdateJob:j=>{updated=j;setJobs([j]);},onNotification:m=>notices.push(m)}));}
  render(React.createElement(Host));
  await user.click(screen.getByRole('button',{name:'Complete'}));
  await user.click(within(screen.getByRole('alertdialog')).getByRole('button',{name:'Cancel'})); assert.equal(updated,undefined);
  await user.click(screen.getByRole('button',{name:'Complete'}));
  await user.click(within(screen.getByRole('alertdialog')).getByRole('button',{name:'Complete order'}));
  assert.equal(updated.lifecycleStatus,'COMPLETED'); assert.equal(updated.status,'completed'); assert.equal(updated.version,4); assert.match(notices.at(-1)!,/completed/);
  await waitFor(()=>assert.equal(screen.queryByRole('button',{name:'Complete'}) === null, true, 'still present'));
});

test('dispatcher cancels an assigned order from order details after confirming', async()=>{
  const {MonitorOrderDetails}=await import('../src/components/orders/MonitorOrderDetails');
  const {ConfirmDialogHost}=await import('../src/components/ui/ConfirmDialog');
  const {INITIAL_JOBS}=await import('./fixtures/mockData');
  const ctx=loadPricingContext(); const input={...createDefaultOrderInput(ctx),routeKm:15,estimatedMinutes:40};
  const job:any={...INITIAL_JOBS[0],lifecycleStatus:'IN_PROGRESS',assignedDriverId:'drv',version:3,pricingInput:input,pricing:priceOrder(input,ctx)};
  const user=userEvent.setup({document}); let updated:any; const notices:string[]=[];
  function Host(){const [jobs,setJobs]=React.useState([job]);return React.createElement(React.Fragment,null,React.createElement(ConfirmDialogHost),
    React.createElement(MonitorOrderDetails,{job,jobs,drivers:[],onClose:()=>{},onEdit:()=>{},onUpdateJob:j=>{updated=j;setJobs([j]);},onNotification:m=>notices.push(m)}));}
  render(React.createElement(Host));
  await user.click(screen.getByRole('button',{name:'Cancel'}));
  const confirm=screen.getByRole('alertdialog'); assert.match(confirm.textContent!,/removed from its driver's route/);
  await user.click(within(confirm).getByRole('button',{name:'Keep order'})); assert.equal(updated,undefined);
  await user.click(screen.getByRole('button',{name:'Cancel'}));
  await user.click(within(screen.getByRole('alertdialog')).getByRole('button',{name:'Cancel order'}));
  assert.equal(updated.lifecycleStatus,'CANCELLED'); assert.equal(updated.version,4); assert.match(notices.at(-1)!,/cancelled/);
  await waitFor(()=>assert.equal(screen.queryByRole('button',{name:'Cancel'}) === null, true, 'still present'));
  assert.equal(screen.queryByRole('button',{name:'Complete'}),null);
});

test('shipper standing assignment round-trips and becomes a booking constraint', async()=>{
  const {shipperToCustomer,customerToShipper}=await import('../src/operations/adapters');
  const {applyCustomerDefaults}=await import('../src/domain/orderAdapters');
  const {shipperAssignment}=await import('../src/operations/shipperAssignment');
  const row:any={id:'s1',number:'S1',name:'Carrier',kind:'INDIVIDUAL',company_name:'',email:'s@example.ca',phone:'',warehouse:{text:'100 Main St, Vancouver, BC V6A 2S5',city:'Vancouver',province:'BC',postal_code:'V6A 2S5',country:'CA',latitude:49.28,longitude:-123.1},status:'ACTIVE',rate_card_id:null,discount:{kind:'NONE',value:0},instructions:'',created_at:'2026-10-15',assigned_driver_id:'d1',assigned_driver_name:'Dana'};
  const shipper=shipperToCustomer(row);
  assert.equal(customerToShipper(shipper,row).assigned_driver_id,'d1');
  assert.equal(customerToShipper({...shipper,assignedDriverId:null},row).assigned_driver_id,null);
  assert.equal(customerToShipper({...shipper,assignedDriverId:undefined},row).assigned_driver_id,'d1');
  const ctx=loadPricingContext(); const input=createDefaultOrderInput(ctx);
  const booked=applyCustomerDefaults(input,shipper);
  assert.equal(booked.requiredDriverId,'d1'); assert.equal(booked.requiredDriverName,'Dana');
  assert.equal(applyCustomerDefaults(booked,undefined).requiredDriverId,null);
  assert.deepEqual(shipperAssignment({booking:{assigned_driver:{id:'d1',name:'Dana'}}}),{id:'d1',name:'Dana'});
  assert.equal(shipperAssignment({booking:{assigned_driver:{id:3,name:'invalid'}}}),null);
});
test('driver Qualifications card checks load sizes and DG; the last size stays checked, the helper checkbox is gone and the crew size is kept', async()=>{
  const user=userEvent.setup({document}); let saved:any;
  const driver=normalizeDriver({...INITIAL_DRIVERS[0],currentVehicleId:null,email:'driver@example.ca',address:'100 Main St, Vancouver, BC V6A 2S5',crewSize:2,skills:[]});
  render(React.createElement(DriverEditor,{driver,drivers:[driver],onSave:d=>saved=d,onCancel:()=>{}}));
  assert.equal(screen.queryByRole('checkbox',{name:/Works with a helper/}),null);
  assert.ok(screen.getByRole('heading',{name:'Qualifications'}));
  const boxes=within(screen.getByRole('group',{name:'Qualifications'})).getAllByRole('checkbox') as HTMLInputElement[];
  assert.deepEqual(boxes.map(box=>[box.labels?.[0]?.textContent,box.checked]),[['Drives full truckloads (FTL)',true],['Takes less than truckload (LTL) shipments',true],['Delivers small parcels',true],['Certified for dangerous goods (DG)',false]]);
  const sizes=boxes.slice(0,3);
  await user.click(sizes[0]); await user.click(sizes[2]);
  assert.equal(sizes[1].checked,true); assert.equal(sizes[1].disabled,true,'The only remaining size cannot be cleared');
  await user.click(sizes[2]); assert.equal(sizes[1].disabled,false);
  await user.click(boxes[3]);
  await user.click(screen.getByRole('button',{name:'Save driver'}));
  assert.deepEqual(saved.loadSizes,['LTL','SMALL_PARCEL']); assert.deepEqual(saved.skills,['DG']); assert.equal(saved.crewSize,2);
  const {driverFromUi}=await import('../src/operations/adapters');
  assert.deepEqual(driverFromUi(saved).load_sizes,['LTL','SMALL_PARCEL']);
});
