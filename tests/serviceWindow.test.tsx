import { JSDOM } from 'jsdom';
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import React from 'react';
const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost/acme/orders', pretendToBeVisual: true });
for (const name of ['window','document','navigator','HTMLElement','HTMLInputElement','Element','Node','NodeFilter','Event','CustomEvent','MutationObserver','getComputedStyle','localStorage','location','history']) Object.defineProperty(globalThis,name,{configurable:true,writable:true,value:dom.window[name as keyof Window]});
HTMLElement.prototype.scrollIntoView=()=>{};
const {render,screen,cleanup}=await import('@testing-library/react');
const {default:userEvent}=await import('@testing-library/user-event');
const {OrderPricingForm}=await import('../src/components/pricing/OrderPricingForm');
const {loadPricingContext,priceOrder,createBookingInput}=await import('../src/lib/orderPricing');
const {addHours,readyNowIfUnscheduled,sameDayStops,windowedStops}=await import('../src/lib/serviceWindow');
const {catalogFromUi,catalogToService}=await import('../src/operations/pricingAdapters');
import type {PricingOrderInput} from '../src/types/pricing';
afterEach(()=>{cleanup();localStorage.clear();});

const zone='America/Vancouver', ctx=loadPricingContext();
const service=(code:string)=>ctx.catalogue.services.find(s=>s.code===code)!;
function setup(code:string,pickupAt?:string,edit=(input:PricingOrderInput)=>input){
 const base=createBookingInput(ctx);let current:PricingOrderInput=edit({...base,serviceId:service(code).id,scheduledAt:pickupAt??null,scheduledEndAt:null,
  stops:base.stops.map(s=>({...s,label:'100 Main St, Vancouver, BC V6A 2S5',windowStart:s.type==='PICKUP'?pickupAt:undefined,windowEnd:undefined}))});
 function Form(){const[value,setValue]=React.useState(current);current=value;return <OrderPricingForm value={value} onChange={setValue} ctx={ctx} snapshot={priceOrder(value,ctx)} showStopAddresses />;}
 render(<Form/>);
 return {user:userEvent.setup({document}),get current(){return current;}};
}

test('a service window sets each drop-off from its pickup, exactly across a daylight-saving change',()=>{
 const stops=createBookingInput(ctx).stops.map(s=>s.type==='PICKUP'?{...s,windowStart:'2026-12-03T10:15'}:s);
 assert.equal(windowedStops(stops,4,zone).find(s=>s.type==='DROPOFF')!.windowEnd,'2026-12-03T14:15');
 assert.equal(windowedStops(stops.map(s=>({...s,windowStart:undefined})),4,zone).find(s=>s.type==='DROPOFF')!.windowEnd,undefined);
 assert.equal(windowedStops(stops,null,zone),stops);
 // Toronto, not Vancouver: tz data 2026e keeps British Columbia on UTC−7 all year, so its offsets differ between Node versions.
 const eastern='America/Toronto';
 // Like the API, a pickup without a ready time counts from the scheduled pickup; saved instants read as company wall time.
 assert.equal(windowedStops(stops.map(s=>({...s,windowStart:undefined})),2,eastern,'2026-12-03T18:15:00Z').find(s=>s.type==='DROPOFF')!.windowEnd,'2026-12-03T15:15');
 // Clocks fall back at 02:00 on 2026-11-01: two real hours after 00:30 is 01:30 wall time.
 assert.equal(addHours('2026-11-01T00:30',2,eastern),'2026-11-01T01:30');
});

test('only a service with no window books an untimed order as ready now',()=>{
 const now=new Date('2026-12-03T18:00:20Z'), base=createBookingInput(ctx);
 assert.equal(readyNowIfUnscheduled({...base,serviceId:service('SAME_DAY').id,scheduledAt:null},ctx.catalogue.services,now).scheduledAt,'2026-12-03T18:01:00.000Z');
 assert.equal(readyNowIfUnscheduled({...base,serviceId:service('DIRECT').id,scheduledAt:null},ctx.catalogue.services,now).scheduledAt,'2026-12-03T18:01:00.000Z');
 assert.equal(readyNowIfUnscheduled({...base,serviceId:service('RUSH_4H').id,scheduledAt:null},ctx.catalogue.services,now).scheduledAt,null);
 assert.equal(readyNowIfUnscheduled({...base,serviceId:service('SAME_DAY').id,scheduledAt:'2026-12-04T09:00'},ctx.catalogue.services,now).scheduledAt,'2026-12-04T09:00');
 assert.equal(readyNowIfUnscheduled({...base,loadSize:'FTL',serviceId:service('SAME_DAY').id,scheduledAt:null},ctx.catalogue.services,now).scheduledAt,null);
});

test('Same-Day leaves the pickup time optional and sets a read-only delivery time; a windowed service too',async()=>{
 const optionalTimes=()=>screen.queryAllByText('(optional)').filter(el=>!el.closest('label[for="order-reference-number"]')).length;
 setup('SAME_DAY');
 assert.equal(optionalTimes(),1);
 assert.equal(screen.queryByRole('button',{name:/Stop 2 deliver by date/}),null);
 assert.equal(screen.getByRole('textbox',{name:'Stop 2 deliver by'}).textContent,'Set from the pickup time');
 cleanup();
 // A saved or emailed Same-Day order opens with its delivery at 17:00 on the pickup day, whatever was sent.
 const saved=setup('SAME_DAY','2026-12-10T11:00',input=>({...input,stops:input.stops.map(s=>s.type==='DROPOFF'?{...s,windowEnd:'2026-12-12T15:00'}:s)}));
 assert.equal(saved.current.stops.find(s=>s.type==='DROPOFF')!.windowEnd,'2026-12-10T17:00');
 assert.match(screen.getByRole('textbox',{name:'Stop 2 deliver by'}).textContent!,/17:00/);
 cleanup();
 setup('PRIORITY_2H');
 assert.equal(optionalTimes(),0);
 assert.equal(screen.queryByRole('button',{name:/Stop 2 deliver by date/}),null);
 assert.equal(screen.getByRole('textbox',{name:'Stop 2 deliver by'}).textContent,'Set from the pickup time');
 cleanup();
 const form=setup('PRIORITY_2H','2026-12-03T10:00');
 assert.match(screen.getByRole('textbox',{name:'Stop 2 deliver by'}).textContent!,/12:00/);
 await form.user.click(screen.getByRole('combobox',{name:'Service'}));
 await form.user.click(screen.getByRole('option',{name:service('RUSH_4H').name}));
 assert.equal(form.current.stops.find(s=>s.type==='DROPOFF')!.windowEnd,'2026-12-03T14:00');
 assert.equal(form.current.scheduledEndAt,'2026-12-03T14:00');
 assert.match(screen.getByRole('textbox',{name:'Stop 2 deliver by'}).textContent!,/14:00/);
 assert.ok(screen.getByText(`${service('RUSH_4H').name}: pickup time + 4 hours.`));
});

test('a windowed delivery time follows the pickup however the form got it, and a matching saved time is left alone',async()=>{
 const form=setup('RUSH_4H','2026-12-03T10:00');
 await new Promise(resolve=>setTimeout(resolve,0));
 assert.equal(form.current.stops.find(s=>s.type==='DROPOFF')!.windowEnd,'2026-12-03T14:00');
 assert.equal(form.current.scheduledEndAt,'2026-12-03T14:00');
 cleanup();
 const base=createBookingInput(ctx);let changes=0;
 const saved:PricingOrderInput={...base,serviceId:service('RUSH_4H').id,scheduledAt:'2026-12-03T18:00:00Z',scheduledEndAt:null,
  stops:base.stops.map(s=>s.type==='PICKUP'?{...s,windowStart:'2026-12-03T18:00:00Z'}:{...s,windowEnd:'2026-12-03T22:00:00Z'})};
 render(<OrderPricingForm value={saved} onChange={()=>{changes++;}} ctx={ctx} snapshot={priceOrder(saved,ctx)} showStopAddresses />);
 await new Promise(resolve=>setTimeout(resolve,0));
 assert.equal(changes,0);
});

test('a Same-Day drop-off is suggested for 17:00 on its pickup date, or end of day after a later pickup',()=>{
 const stops=createBookingInput(ctx).stops.map(s=>s.type==='PICKUP'?{...s,windowStart:'2026-12-03T07:00'}:s);
 const due=(edited:typeof stops)=>sameDayStops(edited,zone).find(s=>s.type==='DROPOFF')!.windowEnd;
 assert.equal(due(stops),'2026-12-03T17:00');
 assert.equal(due(stops.map(s=>s.type==='DROPOFF'?{...s,windowEnd:'2026-12-05T15:30'}:s)),'2026-12-03T17:00');
 assert.equal(due(stops.map(s=>s.type==='PICKUP'?{...s,windowStart:'2026-12-03T18:00'}:s)),'2026-12-03T23:59');
 assert.equal(due(stops.map(s=>({...s,windowStart:undefined}))),undefined);
 const unchanged=stops.map(s=>s.type==='DROPOFF'?{...s,windowEnd:'2026-12-03T17:00'}:s);
 assert.deepEqual(sameDayStops(unchanged,zone),unchanged);
});

test('the form has no stop notes, package description or pallet count: Qty counts pallets',()=>{
 setup('SAME_DAY','2026-12-10T07:00');
 for(const label of [/notes for driver/,/Package 1 description/,/Package 1 pallets/])assert.equal(screen.queryByLabelText(label),null);
 cleanup();
});

test('Same-Day picks up from 07:00 and suggests delivery by 17:00 that day; switching to Same-Day moves it',async()=>{
 const form=setup('SAME_DAY');
 await form.user.click(screen.getByRole('button',{name:/Stop 1 ready at date/}));
 const calendar=screen.getByRole('dialog',{name:/Stop 1 ready at date calendar/});
 const later=Array.from(calendar.querySelectorAll('button')).filter(b=>!b.hasAttribute('disabled')&&/^\d+$/.test(b.textContent!.trim())).at(-1)!;
 await form.user.click(later);
 const pickup=form.current.stops.find(s=>s.type==='PICKUP')!.windowStart!, drop=form.current.stops.find(s=>s.type==='DROPOFF')!.windowEnd;
 assert.match(pickup,/T07:00$/);
 assert.equal(drop,`${pickup.slice(0,10)}T17:00`);
 assert.equal(form.current.scheduledEndAt,drop);
 cleanup();
 const rush=setup('PRIORITY_2H','2026-12-03T10:00');
 await rush.user.click(screen.getByRole('combobox',{name:'Service'}));
 await rush.user.click(screen.getByRole('option',{name:service('SAME_DAY').name}));
 assert.equal(rush.current.stops.find(s=>s.type==='DROPOFF')!.windowEnd,'2026-12-03T17:00');
});

test('a service keeps its time window through the API catalogue adapters',()=>{
 const row={id:'s1',code:'RUSH',kind:'SERVICE',active:true,version:1,data:{name:'Rush',description:'',amount:'15',taxable:true,fuel_eligible:true,exclusive_vehicle:false,window_hours:4}} as unknown as Parameters<typeof catalogToService>[0];
 const ui=catalogToService(row);
 assert.equal(ui.windowHours,4);
 assert.equal(catalogFromUi({...ui,windowHours:null},row).window_hours,null);
 assert.equal(catalogFromUi(ui,row).window_hours,4);
});
