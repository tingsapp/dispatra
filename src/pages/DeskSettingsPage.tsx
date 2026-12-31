import { InvoiceSettingsEditor, PreferencesEditor, TaxEditor } from '../portal/CompanySettingsEditors';
import { Tabs } from '../components/ui/Tabs';
import { MailboxSettings } from '../components/settings/MailboxSettings';
import { SettingsLayout, type SettingsPageProps } from '../components/settings/SettingsLayout';

/** Dispatcher desk settings. Loads are billed at the broker's agreed rate and each carrier has its own fee, so there is
 * no pricing here; equipment types are one platform list managed in the admin console (2026-12-31). */
export function DeskSettingsPage(_props: SettingsPageProps) {
  return <SettingsLayout description="When invoices go out, taxes, the mailbox invoices are sent from, and your time zone and units.">
    <Tabs label="Settings sections" initialActiveId={typeof window === 'undefined' ? undefined : new URLSearchParams(window.location.search).get('tab') ?? undefined} items={[
      { id: 'invoices', label: 'Invoices', content: <div className="app-settings-cards"><InvoiceSettingsEditor /></div> },
      { id: 'taxes', label: 'Taxes', content: <div className="app-settings-cards"><TaxEditor freight /></div> },
      { id: 'mailbox', label: 'Mailbox', content: <div className="app-settings-cards"><MailboxSettings /></div> },
      { id: 'preferences', label: 'Preferences', content: <div className="app-settings-cards"><PreferencesEditor regionalOnly /></div> },
    ]} />
  </SettingsLayout>;
}
