import { JSDOM } from 'jsdom';
import assert from 'node:assert/strict';
import { after, afterEach, test } from 'node:test';
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
const dom = new JSDOM('<!doctype html><html><body></body></html>', {url:'http://localhost/acme/integrations',pretendToBeVisual:true});
for (const name of ['window','document','navigator','HTMLElement','HTMLInputElement','Element','Node','NodeFilter','Event','CustomEvent','MutationObserver','getComputedStyle','localStorage','location','history']) Object.defineProperty(globalThis,name,{configurable:true,value:dom.window[name as keyof Window]});
HTMLElement.prototype.scrollIntoView=()=>{};
let reducedMotion=false;
window.matchMedia=(()=>({matches:reducedMotion,addEventListener(){},removeEventListener(){}})) as never;
const {render,screen,cleanup,within,waitFor,act}=await import('@testing-library/react');
const {default:userEvent}=await import('@testing-library/user-event');
const {operations}=await import('../src/operations/api');
const {ConfirmDialogHost}=await import('../src/components/ui/ConfirmDialog');
const {api}=await import('../src/portal/api');
const {WorkspaceAccount,useWorkspaceAccount}=await import('../src/portal/WorkspaceAccount');
const {Sidebar}=await import('../src/components/Sidebar');
import type {Account} from '../src/portal/api';
import type {SettingsView} from '../src/portal/WorkspaceAccount';
const originalApi={companySettings:api.companySettings,saveCompanySettings:api.saveCompanySettings};
let cache:QueryClient;
function mount(node:React.ReactElement){cache=new QueryClient({defaultOptions:{queries:{retry:false,gcTime:0}}});render(<QueryClientProvider client={cache}><ConfirmDialogHost />{node}</QueryClientProvider>);return userEvent.setup({document});}
afterEach(()=>{cleanup();cache?.clear();Object.assign(api,originalApi);localStorage.clear();reducedMotion=false;});after(()=>dom.window.close());

const dispatcher={id:'dispatcher-1',role:'DISPATCHER',login_id:'dispatcher@example.com',display_name:'Dispatcher',organization:{id:'company-1',slug:'acme',name:'Acme',active:true}} as Account;
function savedSettings(checked:boolean):SettingsView {
 return {id:'settings-1',version:5,created_at:'2026-10-14T00:00:00Z',data:{company_name:'Acme',invoice_week_ends:'SUNDAY',invoice_due_days:7,fee_invoice_auto_send:false,carrier_invoice_auto_send:false,contact_name:'Dispatcher',email:'dispatcher@example.com',phone:'6045550188',address:'Saved company address',logo_url:'',currency:'CAD',time_zone:'America/Vancouver',weight_unit:'kg',dimension_unit:'cm',distance_unit:'km',tax_registration_number:'',gst_enabled:true,gst_percent:'5',provincial_enabled:false,provincial_percent:'0',stop_reasons_version:2,stop_minutes_small_parcel:10,stop_minutes_ltl:20,stop_minutes_ftl:45,maximum_active_orders:3,dispatch_mode:'AUTO',spread_work:false}};
}
test('sidebar account uses Profile name and company logo, follows saved settings and keeps the Settings gear', async () => {
 api.companySettings=async()=>({...savedSettings(false),data:{...savedSettings(false).data,company_name:'Demo',contact_name:'  John Smith  ',logo_url:'/company-logo.png'}});
 const account={...dispatcher,display_name:'Stale Session Name'};
 function AccountSidebar(){
  const [open,setOpen]=React.useState(false);
  return <Sidebar activeTab="monitor" isOpen onToggle={()=>{}} setActiveTab={()=>{}} showAccountPopover={open}
   setShowAccountPopover={setOpen} onActionNotification={()=>{}} onOpenPricing={()=>{}} dispatchMode="AUTO" onDispatchModeChange={()=>{}} />;
 }
 const user=mount(<WorkspaceAccount account={account}><AccountSidebar /></WorkspaceAccount>);
 const card=await screen.findByRole('button',{name:'Dispatcher account'});
 assert.equal(card.querySelector('.app-account-name')?.textContent?.trim(),'John');
 assert.ok(within(card).getByText('Demo',{exact:true}));
 assert.equal(card.querySelector('img')?.getAttribute('src'),'/company-logo.png');
 assert.equal(card.querySelector('img')?.getAttribute('alt'),'Demo logo');
 assert.equal(within(card).queryByText('Dispatcher',{exact:true}),null);
 act(()=>cache.setQueryData(['company-settings','acme'],{...savedSettings(false),data:{...savedSettings(false).data,company_name:'Demo',logo_url:'/updated-company-logo.png'}}));
 await waitFor(()=>assert.equal(card.querySelector('img')?.getAttribute('src'),'/updated-company-logo.png'));
 assert.ok(card.querySelector('img')?.classList.contains('object-contain'));
 act(()=>cache.setQueryData(['company-settings','acme'],{...savedSettings(false),data:{...savedSettings(false).data,company_name:'Demo',logo_url:''}}));
 await waitFor(()=>assert.ok(card.querySelector('img') === null, 'expected element to be absent'));
 assert.ok(within(card).getByText('D',{exact:true}));
 act(()=>cache.setQueryData(['company-settings','acme'],{...savedSettings(false),data:{...savedSettings(false).data,company_name:'Updated Company'}}));
 await waitFor(()=>assert.ok(within(card).getByText('Updated Company',{exact:true})));
 await user.click(card);
 const settings=screen.getByRole('menuitem',{name:'Settings'});
 assert.ok(settings.querySelector('svg.lucide-settings'));
 assert.equal(settings.querySelector('svg.lucide-file-text'),null);
 await user.keyboard('{Escape}');
 assert.equal(document.activeElement,card);
});

test('saving Profile contact name and company logo updates the mounted authenticated sidebar', async () => {
 const {CompanyProfilePage}=await import('../src/portal/CompanyProfilePage');
 Object.defineProperty(globalThis,'FileReader',{configurable:true,value:dom.window.FileReader});
 let saved={...savedSettings(false),data:{...savedSettings(false).data,company_name:'Demo',contact_name:'John Smith',logo_url:''}};
 api.companySettings=async()=>saved;
 api.saveCompanySettings=async(_slug,body)=>{saved={...saved,version:saved.version+1,data:{...body.data,gst_percent:String(body.data.gst_percent),provincial_percent:String(body.data.provincial_percent),dispatch_fee_percent:body.data.dispatch_fee_percent==null?null:String(body.data.dispatch_fee_percent)}};return saved;};
 const user=mount(<WorkspaceAccount account={{...dispatcher,display_name:'John Smith'}}>
  <Sidebar activeTab="profile" isOpen onToggle={()=>{}} setActiveTab={()=>{}} showAccountPopover={false}
   setShowAccountPopover={()=>{}} onActionNotification={()=>{}} dispatchMode="AUTO" onDispatchModeChange={()=>{}} />
  <CompanyProfilePage />
 </WorkspaceAccount>);
 const card=await screen.findByRole('button',{name:'Dispatcher account'});
 const png=new dom.window.File([Uint8Array.from([137,80,78,71])],'company.png',{type:'image/png'});
 await user.upload(document.querySelector('input[type=file]') as HTMLInputElement,png);
 await screen.findByRole('button',{name:'Change company logo'});
 assert.equal(card.querySelector('img'),null,'Unsaved draft must not replace the saved logo.');
 await user.clear(screen.getByLabelText('Full name'));
 await user.type(screen.getByLabelText('Full name'),'Jane Brown');
 assert.equal(card.querySelector('.app-account-name')?.textContent?.trim(),'John');
 await user.click(screen.getByRole('button',{name:'Save company'}));
 await waitFor(()=>assert.ok(card.querySelector('img')?.getAttribute('src')?.startsWith('data:image/png;base64,')));
 assert.equal(card.querySelector('img')?.getAttribute('src'),saved.data.logo_url);
 assert.equal(card.querySelector('.app-account-name')?.textContent?.trim(),'Jane');
 await user.click(screen.getByRole('button',{name:'Remove company logo'}));
 assert.ok(card.querySelector('img'),'Removal is still an unsaved draft.');
 await user.click(screen.getByRole('button',{name:'Save company'}));
 await waitFor(()=>assert.ok(card.querySelector('img') === null, 'expected element to be absent'));
 assert.ok(within(card).getByText('D',{exact:true}));
 assert.equal(saved.data.logo_url,'');
});

test('Preferences Spread work switch saves the setting with the rest of the settings',async()=>{
 const {PreferencesEditor}=await import('../src/portal/CompanySettingsEditors');
 let server=savedSettings(false);api.companySettings=async()=>server;
 const writes:Parameters<typeof api.saveCompanySettings>[1][]=[];
 api.saveCompanySettings=async(_slug,body)=>{writes.push(body);server={...server,version:body.version+1,data:body.data as SettingsView['data']};return server;};
 const user=mount(<WorkspaceAccount account={dispatcher}><PreferencesEditor /></WorkspaceAccount>);
 const toggle=await screen.findByRole('switch',{name:'Spread work'});
 assert.equal(toggle.getAttribute('aria-checked'),'false');
 await user.click(toggle);assert.equal(toggle.getAttribute('aria-checked'),'true');
 await user.click(screen.getByRole('button',{name:'Save preferences'}));
 await waitFor(()=>assert.equal(writes.length,1));
 assert.equal(writes[0].data.spread_work,true);assert.equal(writes[0].data.dispatch_mode,server.data.dispatch_mode);
});

test('Settings → Invoices has no fee field, and saves week end and both auto-send switches; a carrier fee is required', async () => {
 const {InvoiceSettingsEditor,dispatchFeeError}=await import('../src/portal/CompanySettingsEditors');
 assert.equal(dispatchFeeError(''),null); assert.ok(dispatchFeeError('',true)); assert.equal(dispatchFeeError('8.5',true),null);
 for (const bad of ['0','51','8.555']) assert.ok(dispatchFeeError(bad),bad);
 let saved={...savedSettings(false),data:{...savedSettings(false).data,dispatch_fee_percent:'8'}} as SettingsView;
 let body:any;
 api.companySettings=async()=>saved;
 api.saveCompanySettings=async(_slug,payload)=>{body=payload;saved={...saved,version:saved.version+1,data:{...saved.data,...payload.data} as SettingsView['data']};return saved;};
 const user=mount(<WorkspaceAccount account={dispatcher}><InvoiceSettingsEditor /></WorkspaceAccount>);
 await user.click(await screen.findByRole('combobox',{name:'Week ends on'}));
 assert.equal(screen.queryByLabelText('Fee (% of the load rate)'),null);
 await user.click(await screen.findByRole('option',{name:'Friday'}));
 assert.ok(screen.getByText(/ready on Saturday/));
 const auto=screen.getByRole('switch',{name:'Send fee invoices automatically'});
 assert.equal(auto.getAttribute('aria-checked'),'false'); assert.ok(screen.getByText(/wait on the Invoices page for you to review/));
 await user.click(auto);
 assert.equal(auto.getAttribute('aria-checked'),'true'); assert.ok(screen.getByText(/is emailed on Saturday for the week before/));
 const carrierAuto=screen.getByRole('switch',{name:'Send carrier invoices automatically'});
 assert.ok(screen.getByText(/Review each invoice on the load/)); await user.click(carrierAuto); assert.ok(screen.getByText(/as soon as the signed POD is uploaded/));
 await user.click(screen.getByRole('button',{name:'Save'}));
 await waitFor(()=>assert.ok(body));
 // The former standard fee stays as saved, for carriers that have no fee of their own yet.
 assert.equal(body.data.dispatch_fee_percent,'8'); assert.equal(body.data.invoice_week_ends,'FRIDAY'); assert.equal(body.data.fee_invoice_auto_send,true); assert.equal(body.data.carrier_invoice_auto_send,true);
});
