import {
  BarChart2,
  Building2,
  ClipboardList,
  HelpCircle,
  Handshake,
  MessageSquare,
  Truck,
  ReceiptText,
  User
} from 'lucide-react';
import React from 'react';
import { AccountMenu } from './layout/AccountMenu';
import { SidebarHeader } from './layout/SidebarHeader';
import { WorkspaceIcon } from './layout/WorkspaceIcon';
import { useSidebarDrawer } from './layout/useSidebarDrawer';
import { useWorkspaceAccount } from '../portal/WorkspaceAccount';
import { SETTINGS_NAVIGATION_EVENT } from './settings/useSettingsGuard';
import { Notice } from '../portal/ui';
import { Switch } from './ui/Switch';

interface SidebarProps {
  unreadMessages?: number;
  ordersAttentionCount?: number;
  ordersAttentionCapped?: boolean;
  carrierPaperAlerts?: { count: number; urgent: boolean };
  chatEnabled?: boolean;
  loggingOut?: boolean;
  logoutError?: unknown;
  activeTab: string;
  isOpen: boolean;
  onToggle: () => void;
  setActiveTab: (tab: string) => void;
  showAccountPopover: boolean;
  setShowAccountPopover: React.Dispatch<React.SetStateAction<boolean>>;
  onActionNotification: (msg: string) => void;
  /** Ends the dispatcher session and returns to the login page. */
  onLogout?: () => void;
  onOpenPricing?: () => void;
  dispatchModePending?: boolean;
  dispatchMode: 'AUTO' | 'MANUAL';
  onDispatchModeChange: (mode: 'AUTO' | 'MANUAL') => void;
  onOpenProfile?: () => void;
  onOpenHelp?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  unreadMessages = 0,
  ordersAttentionCount = 0,
  ordersAttentionCapped = false,
  carrierPaperAlerts = { count: 0, urgent: false },
  chatEnabled = false,
  loggingOut = false,
  logoutError,
  activeTab,
  isOpen,
  onToggle,
  setActiveTab,
  showAccountPopover,
  setShowAccountPopover,
  onActionNotification,
  onLogout,
  onOpenPricing,
  dispatchMode,
  dispatchModePending = false,
  onDispatchModeChange,
  onOpenProfile,
  onOpenHelp
}) => {
  const { mobile, panelRef } = useSidebarDrawer(isOpen, () => { if (isOpen) onToggle(); });
  const collapsed = !isOpen && !mobile;
  const hidden = !isOpen && mobile;
  // The account card follows the signed-in workspace: saved contact and company settings, then the session.
  const workspace = useWorkspaceAccount();
  const name = workspace ? workspace.settings.data.contact_name.trim() || workspace.account.display_name.trim() || workspace.account.login_id : '';
  const firstName = name.split(/\s+/)[0] || 'Account';
  const companyName = workspace ? workspace.settings.data.company_name.trim() || workspace.account.organization?.name || '' : '';
  const companyLogo = workspace?.settings.data.logo_url ?? '';
  const avatarInitial = companyName.trim().slice(0, 1).toUpperCase() || firstName.slice(0, 1).toUpperCase();

  const logout = () => {
    if (loggingOut) return;
    const proceed = () => { if (onLogout) onLogout(); else onActionNotification('Logged out dispatcher session'); };
    if (window.dispatchEvent(new CustomEvent(SETTINGS_NAVIGATION_EVENT, { cancelable: true, detail: { proceed } }))) proceed();
  };

  const navItems = [
    { id: 'jobs', label: 'Loads', icon: ClipboardList },
    { id: 'vehicles', label: 'Trucks', icon: Truck },
    { id: 'customers', label: 'Carriers', icon: Building2 },
    { id: 'brokers', label: 'Brokers', icon: Handshake },
    { id: 'invoices', label: 'Invoices', icon: ReceiptText },
    ...(chatEnabled ? [{ id: 'messages', label: 'Chat', icon: MessageSquare }] : []),
    { id: 'reports', label: 'Analytics', icon: BarChart2 },
  ];

  return (
    <div
      className={`app-workspace-sidebar h-dvh shrink-0 transition-[width] duration-300 ease-in-out z-30 max-sm:fixed max-sm:inset-y-0 max-sm:left-0 max-sm:z-50 ${isOpen ? 'w-sidebar' : collapsed ? 'w-sidebar-rail' : 'w-0'
        }`}
    >
      <aside
        ref={panelRef}
        role={mobile && isOpen ? 'dialog' : undefined}
        aria-modal={mobile && isOpen ? true : undefined}
        aria-label="Main navigation"
        aria-hidden={hidden}
        inert={hidden}
        data-collapsed={collapsed}
        className={`${collapsed ? 'app-sidebar-rail w-sidebar-rail' : 'w-sidebar'} h-dvh bg-app-sidebar border-r border-app-border flex flex-col justify-between select-none relative transition-[width,transform] duration-300 ease-in-out ${hidden ? '-translate-x-full' : 'translate-x-0'
          }`}
      >
        {/* Top brand */}
        <div className="dispatcher-nav-content">
          <SidebarHeader collapsed={collapsed} mobile={mobile} label="Dispatra, Monitor" current={activeTab === 'monitor'} onToggle={onToggle} onHome={() => {
              setShowAccountPopover(false);
              setActiveTab('monitor');
              if (mobile) onToggle();
            }} />

          {/* Navigation list */}
          <nav className="px-1.5 py-0">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setShowAccountPopover(false);
                    if (item.id === 'profile' && onOpenProfile) onOpenProfile();
                    else if (item.id === 'help' && onOpenHelp) onOpenHelp();
                    else setActiveTab(item.id);
                    onActionNotification(`Navigated to ${item.label}`);
                  }}
                  aria-current={isActive ? 'page' : undefined}
                  aria-label={item.id === 'jobs' && ordersAttentionCount ? `Loads, ${ordersAttentionCount}${ordersAttentionCapped ? '+' : ''} need attention` : item.id === 'messages' && unreadMessages ? `Chat, ${unreadMessages} unread` : item.id === 'customers' && carrierPaperAlerts.count ? `Carriers, ${carrierPaperAlerts.count} with papers to fix` : item.label}
                  title={collapsed ? item.label : undefined}
                  className="app-nav-item relative"
                >
                  <WorkspaceIcon label={item.label} fallback={Icon} />
                  <span className={collapsed ? 'sr-only' : undefined}>{item.label}</span>
                  {item.id === 'jobs' && ordersAttentionCount > 0 && <span aria-hidden className={collapsed ? 'absolute right-1 top-1 size-2 rounded-full bg-rose-500' : 'ml-auto rounded-full bg-rose-100 px-1.5 text-xs text-rose-700'}>{!collapsed && `${ordersAttentionCount}${ordersAttentionCapped ? '+' : ''}`}</span>}
                  {item.id === 'customers' && carrierPaperAlerts.count > 0 && <span aria-hidden title={`${carrierPaperAlerts.count} carrier${carrierPaperAlerts.count === 1 ? '' : 's'} with missing, expired or expiring papers`} className={collapsed ? `absolute right-1 top-1 size-2 rounded-full ${carrierPaperAlerts.urgent ? 'bg-rose-500' : 'bg-amber-500'}` : `ml-auto rounded-full px-1.5 text-xs ${carrierPaperAlerts.urgent ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-800'}`}>{!collapsed && carrierPaperAlerts.count}</span>}
                  {item.id === 'messages' && unreadMessages > 0 && <span aria-hidden className={collapsed ? 'absolute right-1 top-1 size-2 rounded-full bg-rose-500' : 'ml-auto rounded-full bg-rose-100 px-1.5 text-xs text-rose-700'}>{!collapsed && unreadMessages}</span>}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Dispatcher Profile & Anchored Account Popover */}
        <div className="dispatcher-nav-footer p-2">
          <AccountMenu loggingOut={loggingOut} open={showAccountPopover} onOpenChange={setShowAccountPopover}
            modal={mobile}
            collapsed={collapsed}
            activeTab={activeTab}
            onProfile={() => { setActiveTab('profile'); onOpenProfile?.(); }}
            onPricing={() => { if (onOpenPricing) onOpenPricing(); else setActiveTab('rate-cards'); }}
            onIntegration={() => setActiveTab('integrations')}
            onHelp={() => { setActiveTab('help'); onOpenHelp?.(); }}
            onLogout={logout}
            trigger={
          <button
            type="button"
            aria-expanded={showAccountPopover}
            aria-label="Dispatcher account"
            className="app-account-card group"
            title="Dispatcher account"
          >
            <div className="w-8 h-8 rounded-full bg-slate-200 text-slate-700 font-medium text-xs flex items-center justify-center shrink-0 overflow-hidden">
              {companyLogo ? (
                <img
                  src={companyLogo}
                  alt={`${companyName} logo`}
                  className="w-full h-full object-contain"
                  referrerPolicy="no-referrer"
                />
              ) : (
                avatarInitial
              )}
            </div>
            <div className={collapsed ? 'sr-only' : 'min-w-0 flex-1'}>
              <div className="app-account-name text-sm font-medium text-slate-900 leading-snug truncate">
                {firstName}
              </div>
              <div className="text-xs text-slate-500 truncate">{companyName}</div>
            </div>
          </button>
            }
          />

          <Notice error={logoutError} />
          <div className={`mt-1 flex items-center py-3 ${collapsed ? 'justify-center' : 'justify-between px-3'}`} title={collapsed ? `Auto dispatch: ${dispatchMode === 'AUTO' ? 'on' : 'off'}` : undefined}>
            <span className={collapsed ? 'sr-only' : 'text-sm font-normal text-slate-700'}>Auto dispatch</span>
            <Switch
              checked={dispatchMode === 'AUTO'}
              aria-disabled={dispatchModePending}
              aria-busy={dispatchModePending}
              aria-label="Auto dispatch"
              onCheckedChange={checked => {
                if (dispatchModePending) return;
                onDispatchModeChange(checked ? 'AUTO' : 'MANUAL');
              }}
            />
          </div>
        </div>
      </aside>
    </div>
  );
};
