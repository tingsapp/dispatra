import { JSDOM } from 'jsdom';
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import React from 'react';
const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost/acme/orders', pretendToBeVisual: true });
for (const name of ['window','document','navigator','HTMLElement','HTMLInputElement','Element','Node','NodeFilter','Event','CustomEvent','MutationObserver','getComputedStyle','localStorage','location','history']) Object.defineProperty(globalThis,name,{configurable:true,writable:true,value:dom.window[name as keyof Window]});
HTMLElement.prototype.scrollIntoView=()=>{};
const {render,screen,cleanup}=await import('@testing-library/react');
const {directHolds}=await import('../src/domain/directHold');
const {DriverAssignmentMenu}=await import('../src/components/entities/DriverAssignmentMenu');
import type {Job} from '../src/types';
import type {DeliveryService} from '../src/types/simplePricing';
afterEach(()=>cleanup());

const services=[{id:'direct',exclusiveVehicle:true},{id:'same',exclusiveVehicle:false}] as DeliveryService[];
const job=(id:string,driver:string|undefined,serviceId:string,lifecycleStatus:Job['lifecycleStatus']='ASSIGNED')=>({id,jobNumber:id.toUpperCase(),assignedDriverId:driver,serviceId,lifecycleStatus}) as Job;

test('a driver on a Direct order, and a driver with other orders for a Direct order, get a note until it is delivered',()=>{
 const jobs=[job('o-1','d1','direct'),job('o-2','d2','same'),job('o-3','d3','direct','COMPLETED'),job('o-4','d4','direct','CANCELLED')];
 assert.deepEqual([...directHolds({id:'new',serviceId:'same'},jobs,services)],[['d1','On Direct order O-1; it must stay on time']]);
 assert.deepEqual([...directHolds({id:'new',serviceId:'direct'},jobs,services)],[['d1','On Direct order O-1; it must stay on time'],['d2','Has other orders; Direct must stay on time']]);
 // The Direct order itself never limits its own driver.
 assert.equal(directHolds({id:'o-1',serviceId:'direct'},jobs,services).has('d1'),false);
});

test('the assignment menu shows a driver’s Direct note under the name',()=>{
 render(<DriverAssignmentMenu open onOpenChange={()=>{}} onSelect={()=>{}} notes={new Map([['d1','On Direct order O-1; it must stay on time']])}
  drivers={[{id:'d1',name:'Driver One',avatar:'',statusLabel:'On route',driverNumber:'D01'},{id:'d2',name:'Driver Two',avatar:'',statusLabel:'Available',driverNumber:'D02'}]} />);
 assert.match(screen.getByRole('button',{name:/Driver One/}).textContent!,/On Direct order O-1; it must stay on time/);
 assert.doesNotMatch(screen.getByRole('button',{name:/Driver Two/}).textContent!,/Direct/);
});
