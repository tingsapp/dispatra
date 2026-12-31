import { ChatWorkspace } from '../../components/chat/ChatWorkspace';
import { LiveNotices } from '../../components/chat/LiveNotices';
import type { PlatformNotification } from '../api';
import { ADMIN_CHAT, useAdminUnread } from '../../chat/api';
import type { ChatTarget } from '../../chat/navigation';
import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Activity, Building2, CreditCard, CircleDollarSign, Plus, Wrench, MessageSquare, Truck } from 'lucide-react';
import { api, type Account } from '../api';
import { PortalShell } from '../PortalShell';
import { Button, Notice } from '../ui';
import { adminHref, adminRoute, type AdminRoute } from './adminRoutes';
import { CompaniesPage } from './CompaniesPage';
import { CompanyDetailPage } from './CompanyDetailPage';
import { OwnerProfilePage } from './OwnerProfilePage';
import { SubscriptionBillingPage } from './SubscriptionBillingPage';
import { PlatformRevenuePage } from './PlatformRevenuePage';
import { EquipmentTypesPage } from './EquipmentTypesPage';
import { companyKey, agentMonitorKey, agentKeys } from './queryKeys';
import { AgentMonitorPage } from './AgentMonitorPage';
import type { MonitorFocus } from './AgentDetailsDialog';
import { AdminNotificationBell } from './AdminNotificationBell';
import { StatusBadge } from './QueryState';
import { companyInactiveLabel } from './format';

/** Platform owner workspace. Every page is also enforced by ADMIN checks in the API. */
export function AdminPortal({ account, onLogout, loggingOut, logoutError }: { account: Account; onLogout: () => void; loggingOut: boolean; logoutError: unknown }) {
  const [path, setPath] = useState(() => location.pathname);
  const unreadChat = useAdminUnread();
  const [chatTarget, setChatTarget] = useState<ChatTarget | null>(() => { const id = new URLSearchParams(location.search).get('conversation'); return id ? { conversationId: id } : null; });
  const [creating, setCreating] = useState(false);
  const [machineDemo, setMachineDemo] = useState(false);
  const [monitorFocus, setMonitorFocus] = useState<MonitorFocus | null>(null);
  useEffect(() => { const sync = () => setPath(location.pathname); window.addEventListener('popstate', sync); return () => window.removeEventListener('popstate', sync); }, []);
  const route = adminRoute(path);
  const monitor = useQuery({ queryKey: agentMonitorKey(account.id), queryFn: api.agentMonitor, refetchInterval: route?.page === 'monitor' ? 5_000 : 15_000 });
  const cache = useQueryClient();
  const platformCheck = useMutation({ mutationFn: () => api.runTechnicalCheck(crypto.randomUUID()), onSuccess: () => cache.invalidateQueries({ queryKey: agentKeys }) });
  const technical = monitor.data?.agents.find(item => item.agent === 'TECHNICAL');
  const checking = technical?.run && ['QUEUED', 'RUNNING'].includes(technical.run.status) && !technical.stale;
  useEffect(() => { if (route?.page !== 'monitor') { platformCheck.reset(); } }, [route?.page, platformCheck.reset]);
  // Canonicalize /admin, /platform, /admin/login and /platform/companies without adding a history entry.
  useEffect(() => {
    if (route?.page === 'monitor' && path !== '/admin/monitor') { history.replaceState(null, '', '/admin/monitor'); setPath('/admin/monitor'); }
    else if (route?.page === 'companies' && path !== '/admin/companies') { history.replaceState(null, '', '/admin/companies'); setPath('/admin/companies'); }
  }, [route?.page, path]);
  const go = (next: AdminRoute) => { const href = adminHref(next); if (href !== location.pathname) history.pushState(null, '', href); setPath(href); setCreating(false); window.scrollTo(0, 0); };
  const companyId = route?.page === 'company' ? route.id : '';
  // Shares the detail page's cache entry so the header shows the company name.
  const company = useQuery({ queryKey: companyKey(companyId), queryFn: () => api.company(companyId), enabled: Boolean(companyId) }).data;
  const title = !route ? 'Page not found' : route.page === 'equipment' ? 'Equipment' : route.page === 'chat' ? 'Chat' : route.page === 'revenue' ? 'Revenue' : route.page === 'billing' ? 'Subscription' : route.page === 'monitor' ? 'One connected machine.' : route.page === 'profile' ? 'Profile' : route.page === 'company' ? company?.name ?? 'Company' : 'Companies';
  const description = !route ? 'This administration page does not exist.' : route.page === 'equipment' ? 'The equipment types every company picks from for trucks and loads.' : route.page === 'chat' ? 'Conversations with company dispatchers.' : route.page === 'revenue' ? 'Expected recurring revenue.' : route.page === 'billing' ? 'Monthly pricing for both Dispatra plans.' : route.page === 'monitor' ? 'Live engines, agents and data flow.' : route.page === 'profile' ? 'Your owner account and password.' : route.page === 'company' ? 'Company details, subscription and dispatcher account.' : 'Dispatch companies on this Dispatra installation.';
  useEffect(() => { document.title = `${title} · Dispatra administration`; }, [title]);
  return <PortalShell canvas={route?.page === 'monitor'} monitorNav={false} homeOnExpand company="Platform administration" login={account.login_id} primary={title} icon={Activity} settings={false} description={description}
    titleBadge={route?.page === 'company' && company ? <StatusBadge active={company.active} inactiveLabel={companyInactiveLabel(company)} /> : undefined}
    account={{ name: account.display_name || account.login_id, role: 'Platform owner', profileCurrent: route?.page === 'profile' }}
    navigation={[{ label: 'Monitor', href: '/admin/monitor', icon: Activity, current: route?.page === 'monitor', badge: monitor.data?.needs_attention ?? 0,
      badgeLabel: monitor.data?.needs_attention === 1 ? 'report needs attention' : 'reports need attention' },
      { label: 'Companies', href: '/admin/companies', icon: Building2, current: route?.page === 'companies' || route?.page === 'company' },
      { label: 'Equipment', href: '/admin/equipment', icon: Truck, current: route?.page === 'equipment' },
      { label: 'Chat', href: '/admin/chat', icon: MessageSquare, current: route?.page === 'chat', badge: unreadChat.data?.unread ?? 0 },
      { label: 'Subscription', href: '/admin/billing', icon: CreditCard, current: route?.page === 'billing' },
      { label: 'Revenue', href: '/admin/revenue', icon: CircleDollarSign, current: route?.page === 'revenue' }]}
    onNavigate={href => go(adminRoute(href) ?? { page: 'monitor' })} onHome={() => go({ page: 'monitor' })} onSettings={() => go({ page: 'profile' })}
    onLogout={onLogout} loggingOut={loggingOut}
    headerActions={<AdminNotificationBell onOpenChat={id => { setChatTarget({ conversationId: id }); go({ page: 'chat' }); }} accountId={account.id} platformAttention={monitor.data?.platform_attention ?? 0} onOpenCompany={id => go({ page: 'company', id })} onOpenMonitor={() => { setMonitorFocus('ALL'); go({ page: 'monitor' }); }} onOpenOperational={() => { setMonitorFocus('OPERATIONAL'); go({ page: 'monitor' }); }} />}
    actions={route?.page === 'monitor' ? <div className="flex flex-wrap items-center gap-2"><div className="machine-mode" role="group" aria-label="Machine display mode"><button type="button" aria-pressed={!machineDemo} onClick={() => setMachineDemo(false)}><span className="machine-live-dot" />Live system</button><button type="button" aria-pressed={machineDemo} onClick={() => setMachineDemo(true)}>Demo flow</button></div><Button loading={platformCheck.isPending} type="button" size="sm" disabled={platformCheck.isPending || Boolean(checking)} onClick={() => platformCheck.mutate()}><Wrench size={15} />{platformCheck.isPending || checking ? 'Checks queued or running' : 'Run checks'}</Button></div>
      : route?.page === 'companies' ? <Button onClick={() => setCreating(true)}><Plus size={16} />Add company</Button>
      : route?.page === 'equipment' ? <Button onClick={() => setCreating(true)}><Plus size={16} />Add equipment</Button>
      : route?.page === 'company' ? <Button variant="outline" onClick={() => go({ page: 'companies' })}>All companies</Button> : undefined}>

    <LiveNotices<PlatformNotification> slug={ADMIN_CHAT} accountId={account.id} onOpen={row => {
      if (row.target === 'chat' && row.conversation_id) { setChatTarget({ conversationId: row.conversation_id }); go({ page: 'chat' }); }
      else if (row.target === 'operational') { setMonitorFocus('OPERATIONAL'); go({ page: 'monitor' }); }
      else if (row.target === 'monitor') { setMonitorFocus('ALL'); go({ page: 'monitor' }); }
      else go({ page: 'company', id: row.organization_id });
    }} />
    {route?.page === 'chat' && <div className="h-[calc(100dvh-250px)] min-h-[440px]"><ChatWorkspace slug={ADMIN_CHAT} initialTarget={chatTarget} timeZone="UTC" /></div>}
    <Notice error={logoutError} />
    {!route && <div className="py-10 text-center"><Button variant="outline" onClick={() => go({ page: 'monitor' })}>Go to monitor</Button></div>}
    {route?.page === 'companies' && <CompaniesPage creating={creating} onCreatingChange={setCreating} onOpen={id => go({ page: 'company', id })} />}
    {route?.page === 'company' && <CompanyDetailPage key={`${route.id}:${route.tab ?? 'overview'}`} id={route.id} initialTab={route.tab} onBack={() => go({ page: 'companies' })} />}
    {route?.page === 'profile' && <OwnerProfilePage account={account} />}
    {route?.page === 'billing' && <SubscriptionBillingPage />}
    {route?.page === 'equipment' && <EquipmentTypesPage adding={creating} onAddingChange={setCreating} />}
    {route?.page === 'revenue' && <PlatformRevenuePage onOpenCompany={id => go({ page: 'company', id, tab: 'subscription' })} />}
    {route?.page === 'monitor' && <AgentMonitorPage demo={machineDemo} query={monitor} accountId={account.id} focus={monitorFocus} onFocusChange={setMonitorFocus} checkError={platformCheck.error} checkRequested={platformCheck.isSuccess} />}
  </PortalShell>;
}
