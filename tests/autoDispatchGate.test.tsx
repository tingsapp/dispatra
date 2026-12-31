import { JSDOM } from 'jsdom';
import assert from 'node:assert/strict';
import { after, afterEach, test } from 'node:test';
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
const dom = new JSDOM('<!doctype html><html><body></body></html>', {url:'http://localhost/acme/integrations',pretendToBeVisual:true});
for (const name of ['window','document','navigator','HTMLElement','HTMLInputElement','Element','Node','NodeFilter','Event','CustomEvent','MutationObserver','getComputedStyle','localStorage','location','history']) Object.defineProperty(globalThis,name,{configurable:true,value:dom.window[name as keyof Window]});
HTMLElement.prototype.scrollIntoView=()=>{};
window.matchMedia=(()=>({matches:false,addEventListener(){},removeEventListener(){}})) as never;
const {render,screen,cleanup,within,waitFor}=await import('@testing-library/react');
const {default:userEvent}=await import('@testing-library/user-event');
const {ConfirmDialogHost}=await import('../src/components/ui/ConfirmDialog');
const {changeDispatchMode}=await import('../src/operations/changeDispatchMode');
const {api}=await import('../src/portal/api');
const {Sidebar}=await import('../src/components/Sidebar');
import type {SettingsView} from '../src/portal/WorkspaceAccount';
const originalSave=api.saveCompanySettings;
let cache:QueryClient;
afterEach(()=>{cleanup();cache?.clear();api.saveCompanySettings=originalSave;});
after(()=>dom.window.close());
const settings={version:5,data:{dispatch_mode:'MANUAL'}} as SettingsView;
let writes=0;
function Harness({initial='MANUAL'}:{initial?:'AUTO'|'MANUAL'}){
 const [saved,setSaved]=React.useState({...settings,data:{...settings.data,dispatch_mode:initial}});
 const [pending,setPending]=React.useState(false);
 return <Sidebar activeTab="monitor" isOpen onToggle={()=>{}} setActiveTab={()=>{}} showAccountPopover={false} setShowAccountPopover={()=>{}} onActionNotification={()=>{}} dispatchMode={saved.data.dispatch_mode} dispatchModePending={pending} onDispatchModeChange={async mode=>{
  setPending(true);try{const result=await changeDispatchMode('acme',saved,mode);if(result)setSaved(result);}finally{setPending(false);}
 }} />;
}
function mount(props:React.ComponentProps<typeof Harness>={}){
 writes=0;api.saveCompanySettings=async(_slug,body)=>{writes++;return {...settings,version:6,data:body.data} as SettingsView;};
 cache=new QueryClient({defaultOptions:{queries:{retry:false,gcTime:0}}});
 render(<QueryClientProvider client={cache}><ConfirmDialogHost/><Harness {...props}/></QueryClientProvider>);
 return userEvent.setup({document});
}
test('turning on AUTO confirms first and cancellation stays off',async()=>{
 const user=mount();
 await user.click(screen.getByRole('switch',{name:'Auto dispatch'}));await screen.findByRole('alertdialog',{name:'Turn on auto dispatch?'});
 await user.click(screen.getByRole('button',{name:'Cancel'}));assert.equal(writes,0);
 await user.click(screen.getByRole('switch'));await user.click(await screen.findByRole('button',{name:'Turn on'}));
 await waitFor(()=>assert.equal(screen.getByRole('switch').getAttribute('aria-checked'),'true'));assert.equal(writes,1);
});
test('turning off AUTO confirms first',async()=>{
 const user=mount({initial:'AUTO'});
 await user.click(screen.getByRole('switch'));const popup=await screen.findByRole('alertdialog',{name:'Turn off auto dispatch?'});
 await user.click(within(popup).getByRole('button',{name:'Cancel'}));
 assert.equal(writes,0);assert.equal(screen.getByRole('switch').getAttribute('aria-checked'),'true');
 await user.click(screen.getByRole('switch'));await user.click(await screen.findByRole('button',{name:'Turn off'}));
 await waitFor(()=>assert.equal(screen.getByRole('switch').getAttribute('aria-checked'),'false'));
 assert.equal(writes,1);assert.equal(screen.queryByRole('alertdialog'),null);
});
test('server rejection appears in a popup and leaves the switch off',async()=>{
 const user=mount();api.saveCompanySettings=async()=>{throw Error('Auto dispatch is not available right now.');};
 await user.click(screen.getByRole('switch'));await user.click(await screen.findByRole('button',{name:'Turn on'}));
 await screen.findByRole('alertdialog',{name:'Auto dispatch could not be turned on'});
 assert.equal(screen.getByRole('switch').getAttribute('aria-checked'),'false');
 assert.ok(screen.getByText('Auto dispatch is not available right now.'));
});
