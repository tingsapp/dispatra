import { RecordDialogBoundary } from '../components/monitor/RecordDialogBoundary';
import { ActionButton } from '../components/ui/button';
import { usePendingAction } from '../components/ui/usePendingAction';
import { dateTime } from '../lib/dateTimeFormat';
import { ORDER_LIFECYCLE_LABELS } from '../domain/operations';
import { CompanyChatPanel } from '../components/chat/CompanyChatDialog';
import { useWorkspaceAccount } from '../portal/WorkspaceAccount';
import { Tabs } from '../components/ui/Tabs';
import { ListSummary } from '../components/layout/ListSummary';
import { Button } from '../components/ui/button';
import { Dialog, DialogBody, DialogFooter, DialogHeader } from '../components/ui/Dialog';
import { DiscountEditor } from '../components/pricing/RateCardFields';
import { FormSection, ReadFields } from '../components/entities/Fields';
import {
Truck,
Package,
CirclePause,
Building2,
Edit2,
Ellipsis,
ExternalLink,
Plus
} from 'lucide-react';
import React,{ useEffect,useMemo,useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { companySlugForCurrentPath } from '../lib/pageRoutes';
import { allOperations, operations } from '../operations/api';
import { customerToShipper, shipperToCustomer } from '../operations/adapters';
import { useEntityDialog } from '../components/entities/useEntityDialog';
import { PageHeader } from '../components/layout/PageHeader';
import { SearchInput } from '../components/ui/SearchInput';
import { AddressAutocomplete, type SelectedAddress } from '../components/ui/AddressAutocomplete';
import { Select } from '../components/ui/Select';
import { MultiSelect } from '../components/ui/MultiSelect';
import { validateCustomer } from '../domain/validation';
import { confirmDialog } from '../components/ui/ConfirmDialog';
import { Customer,EMPTY_PRICING_RELATIONSHIP,loadCustomers,normalizeCustomer,saveCustomers,shipperRateCardIds } from '../lib/customerStorage';
import { cardLoadSize, LOAD_SIZE_OPTIONS, loadSizeShort } from '../lib/loadSize';
import { loadPricingConfig } from '../lib/pricingStorage';
import { Job } from '../types';
import { ContactInput } from '../components/ui/ContactInput';
import { formatPhone, phoneHref } from '../lib/phone';
import { loadDrivers } from '../lib/driverStorage';
import { DirectoryPasswordForm } from '../components/entities/DirectoryPasswordForm';
import { CarrierForm } from '../freight/CarrierForm';
import { api } from '../portal/api';
import { companySettingsKey } from '../portal/WorkspaceAccount';
import type { Notify } from '../components/ui/popupFeedback';

interface CustomersPageProps {
  /** Render shared record dialogs over the Monitor without the list page. */
  dialogsOnly?: boolean;
  onDialogsClose?: () => void;
  jobs?: Job[];
  onNotification?: Notify;
  openCustomerId?: string;
  onOpenHandled?: () => void;
  onSelectJob?: (jobNumber: string) => void;
  /** Freight desk: a row opens the carrier file instead of the details dialog. */
  onOpenCarrier?: (carrier: Customer) => void;
  /** Freight desk: open this carrier's edit form once the list has loaded. */
  editCustomerId?: string | null;
}

export const CustomersPage: React.FC<CustomersPageProps> = ({
  dialogsOnly = false, onDialogsClose,
  jobs = [],
  onNotification,
  onSelectJob,
  openCustomerId, onOpenHandled, onOpenCarrier, editCustomerId
}) => {
  const slug = companySlugForCurrentPath();
  const queryClient = useQueryClient();
  const shipperQuery = useQuery({ queryKey: ['operations', slug, 'shippers'], queryFn: () => allOperations.shippers(slug!), enabled: !!slug });
  const companyQuery = useQuery({ queryKey: companySettingsKey(slug ?? ''), queryFn: () => api.companySettings(slug!), enabled: !!slug });
  const ratesQuery = useQuery({ queryKey: ['operations', slug, 'rates'], queryFn: () => allOperations.rates(slug!), enabled: !!slug });
  const driverQuery = useQuery({ queryKey: ['operations', slug, 'drivers'], queryFn: () => allOperations.drivers(slug!), enabled: !!slug });
  const vehicleQuery = useQuery({ queryKey: ['operations', slug, 'vehicles'], queryFn: () => allOperations.vehicles(slug!), enabled: !!slug });
  // Freight: every carrier owns its drivers and trucks.
  const fleetOf = (carrierId: string) => ({
    drivers: (driverQuery.data ?? []).filter(row => row.carrier_id === carrierId && !row.archived_at).map(row => row.name),
    trucks: (vehicleQuery.data ?? []).filter(row => row.carrier_id === carrierId && !row.archived_at).map(row => String(row.data.unit_number || row.number)),
  });
  const [localDrivers] = useState(() => slug ? [] : loadDrivers([]));
  const driverOptions = slug ? (driverQuery.data ?? []).filter(d => d.active && !d.archived_at).map(d => ({ value: d.id, label: `${d.name} (${d.number})` }))
    : localDrivers.filter(d => d.accountStatus !== 'INACTIVE').map(d => ({ value: d.id, label: `${d.name} (${d.driverNumber ?? d.id})` }));
  const [localCustomers, setCustomers] = useState<Customer[]>(() => slug ? [] : loadCustomers());
  const customers = slug ? (shipperQuery.data ?? []).map(shipperToCustomer) : localCustomers;
  const [warehouseCoordinates, setWarehouseCoordinates] = useState<SelectedAddress | undefined>();
  const timeZone = useWorkspaceAccount()?.settings.data.time_zone;
  const [initialCredential, setInitialCredential] = useState<{ name: string; email: string; password: string } | null>(null);
  // Pricing lookups for the relationship section, read-only here, edited under Organization Settings.
  const [pricing] = useState(() => loadPricingConfig());
  const customerCards = slug ? (ratesQuery.data ?? []).filter(c => c.active).map(c => ({ id: c.id, name: c.data.name, loadSize: c.data.load_size })) : pricing.rateCards.filter(c => c.status === 'ACTIVE');
  // Imported cards price only orders that carry an external price, so they cannot be attached to a shipper yet.
  const importedCardIds = new Set(slug ? (ratesQuery.data ?? []).filter(c => c.data.method === 'IMPORTED').map(c => c.id) : pricing.rateCards.filter(c => c.pricingMethod === 'IMPORTED').map(c => c.id));
  const defaultCard = slug ? customerCards.find(c => c.id === ratesQuery.data?.find(r => r.active && r.is_default)?.id) : pricing.rateCards.find(c => c.status === 'ACTIVE' && c.scope === 'ORGANIZATION');
  const defaultCardName = defaultCard?.name ?? 'Default';
  // A deleted card no longer names the customer's pricing; the Default applies.
  const cardName = (id: string | null) => customerCards.find((c) => c.id === id)?.name ?? null;
  const cardSize = (id: string) => loadSizeShort(cardLoadSize(customerCards.find(c => c.id === id)));
  /** Attached cards in order with their load size, or the company Default for shippers without one. */
  const cardNames = (customer: Customer) => shipperRateCardIds(customer).filter(id => cardName(id)).map(id => `${cardName(id)} (${cardSize(id)})`).join(', ') || null;
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | Customer['status']>('ALL');

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [selectedCustomerForView, setSelectedCustomerForView] = useState<Customer | null>(null);
  const [detailsTab, setDetailsTab] = useState('details');
  useEffect(() => { setDetailsTab('details'); }, [selectedCustomerForView?.id]);
  useEffect(() => {
    if (!openCustomerId) return;
    const record = customers.find(row => row.id === openCustomerId);
    if (record) { setSelectedCustomerForView(record); onOpenHandled?.(); }
  }, [openCustomerId, customers, onOpenHandled]);
  const view = (customer: Customer) => onOpenCarrier ? onOpenCarrier(customer) : setSelectedCustomerForView(customer);

  // Form state
  const [formData, setFormData] = useState<Partial<Customer>>({
    name: '',
    code: '',
    contactName: '',
    email: '',
    phone: '',
    address: '',
    city: '',
    accountType: 'Enterprise',
    status: 'Active',
    defaultRequirements: [],
    notes: '',
    ...EMPTY_PRICING_RELATIONSHIP
  });
  const formCardIds = shipperRateCardIds({ rateCardId: formData.rateCardId ?? null, rateCardIds: formData.rateCardIds });
  const chosenCardIds = formCardIds.length ? formCardIds : defaultCard ? [defaultCard.id] : [];
  /** One card per load size: picking a card replaces the attached card of the same size. */
  const pickCards = (picked: string[]) => { const added = picked.find(id => !chosenCardIds.includes(id)); return added ? picked.filter(id => id === added || cardSize(id) !== cardSize(added)) : picked; };
  /** Cards grouped under their load size, one pick per group; a size without cards says so. */
  const cardGroups = LOAD_SIZE_OPTIONS.flatMap(({ value: size, label: group }) => {
    const cards = customerCards.filter(c => cardLoadSize(c) === size && (!importedCardIds.has(c.id) || chosenCardIds.includes(c.id)));
    return cards.length ? cards.map(c => ({ value: c.id, group, label: c.id === defaultCard?.id ? `${c.name} · Company default` : c.name }))
      : [{ value: `none-${size}`, group, label: 'No cards for this size yet', disabled: true }];
  });
  /** The shipper's default card goes first; it prices load sizes without their own card. */
  const withDefaultCard = (ids: string[], first?: string) => first && ids.includes(first) ? [first, ...ids.filter(id => id !== first)] : ids;

  // Filtering
  const filteredCustomers = useMemo(() => {
    return customers.filter((c) => {
      const matchesSearch =
        c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        c.code.toLowerCase().includes(searchQuery.toLowerCase()) ||
        c.contactName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        c.address.toLowerCase().includes(searchQuery.toLowerCase()) ||
        c.email.toLowerCase().includes(searchQuery.toLowerCase()) || [...(c.tags ?? []), ...(c.addresses ?? []).map(a => a.address)].join(' ').toLowerCase().includes(searchQuery.toLowerCase());

      const matchesStatus = statusFilter === 'ALL' || c.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [customers, searchQuery, statusFilter]);

  const activeOrderCount = (id: string) => jobs.filter(j => j.customerId === id && j.status !== 'completed').length;
  const persistCustomers = (next: Customer[]) => { try { const normalized = next.map(normalizeCustomer); saveCustomers(normalized); setCustomers(normalized); return true; } catch { onNotification?.('Carrier changes could not be saved in this browser.', 'error'); return false; } };

  // Statistics
  const stats = useMemo(() => {
    const total = customers.length;
    const activeWithJobs = customers.filter((c) => activeOrderCount(c.id) > 0).length;
    const totalActiveJobs = customers.reduce((sum, c) => sum + activeOrderCount(c.id), 0);
    const onHold = customers.filter((c) => c.status === 'On Hold').length;
    return { total, activeWithJobs, totalActiveJobs, onHold };
  }, [customers, jobs]);

  const handleOpenAddModal = () => {
    setEditingCustomer(null);
    setWarehouseCoordinates(undefined);
    setFormData({
      name: '',
      assignedDriverId: null,
      customerType: 'BUSINESS',
      legalName: '',
      contactName: '',
      email: '',
      phone: '',
      address: '',
      city: '',
      accountType: 'Standard Freight',
      status: 'Active',
      defaultRequirements: [],
      notes: '',
      ...EMPTY_PRICING_RELATIONSHIP
    });
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (c: Customer) => {
    setEditingCustomer(c);
    setWarehouseCoordinates(undefined);
    setFormData({ ...c, city: '' });
    setIsModalOpen(true);
  };

  const handleSaveCustomerAction = usePendingAction();
  const handleSaveCustomer = async (e: React.FormEvent) => {
    return handleSaveCustomerAction.run(async () => {
    e.preventDefault();
    if (!formData.name?.trim()) {
      onNotification?.('Carrier name is required.');
      return;
    }

    const legalName = formData.customerType === 'INDIVIDUAL' ? formData.name.trim() : formData.legalName?.trim() ?? '';
    if (formData.customerType !== 'INDIVIDUAL' && !legalName) { onNotification?.('Company name is required.'); return; }
    if (slug) {
      try {
        const previous = editingCustomer ? shipperQuery.data?.find(row => row.id === editingCustomer.id) : undefined;
        const input = customerToShipper({ ...formData, legalName }, previous, warehouseCoordinates);
        const saved = previous
          ? await operations.updateShipper(slug, previous, input, formData.status === 'On Hold' ? 'ON_HOLD' : formData.status === 'Inactive' ? 'INACTIVE' : 'ACTIVE')
          : await operations.createShipper(slug, input);
        await queryClient.invalidateQueries({ queryKey: ['operations', slug, 'shippers'] });
        setIsModalOpen(false);
        if (saved.initial_password) setInitialCredential({ name: saved.name, email: saved.email, password: saved.initial_password });
        else onNotification?.(`Saved carrier "${saved.name}".`, 'success');
      } catch (error) { onNotification?.(error instanceof Error ? error.message : 'Could not save carrier.', 'error'); }
      return;
    }

    // The account code is assigned in the background; the API will own it later.
    const code = formData.code || editingCustomer?.code || `CUST-${Math.floor(1000 + Math.random() * 9000)}`;
    const contactName = formData.customerType === 'INDIVIDUAL' ? formData.name.trim()
      : editingCustomer?.contactName && editingCustomer.contactName !== editingCustomer.name ? editingCustomer.contactName : formData.name.trim();
    const errors = validateCustomer({ ...formData, code }, customers, editingCustomer?.id);
    if (errors.length) { onNotification?.(errors.join(" ").replace(/Customer/g, "Carrier"), 'warning'); return; }
    if (editingCustomer) {
      // Update
      const updated = customers.map((c) =>
        c.id === editingCustomer.id
          ? ({
              ...c,
              ...formData,
              updatedAt: new Date().toISOString(),
              name: formData.name!.trim(),
              legalName,
              contactName,
              code
            } as Customer)
          : c
      );
      if (!persistCustomers(updated)) return;
      onNotification?.(`Updated carrier "${formData.name}".`);
    } else {
      // Add
      const newCustomer: Customer = {
        ...formData,
        updatedAt: new Date().toISOString(),
        id: `cust-${Date.now()}`,
        code,
        name: formData.name!.trim(),
        legalName,
        contactName,
        email: formData.email || '',
        phone: formData.phone || '',
        address: formData.address || '',
        city: '',
        accountType: formData.accountType || 'Standard Freight',
        status: formData.status || 'Active',
        defaultRequirements: formData.defaultRequirements || [],
        billingEmail: '',
        rateCardId: chosenCardIds[0] ?? null,
        rateCardIds: chosenCardIds,
        discount: formData.discount ?? EMPTY_PRICING_RELATIONSHIP.discount,
        taxProfileId: formData.taxProfileId ?? null,
        taxExempt: !!formData.taxExempt,
        totalShipments: 0,
        activeJobsCount: 0,
        notes: formData.notes || '',
        createdAt: new Date().toISOString().split('T')[0]
      };
      const updated = [newCustomer, ...customers];
      if (!persistCustomers(updated)) return;
      onNotification?.(`Added carrier "${newCustomer.name}".`);
    }

    setIsModalOpen(false);

    });
  };

  const handleDeleteCustomer = async (id: string, name: string) => {
    const linked = jobs.filter(j => j.customerId === id).length;
    if (!(await confirmDialog({ title: `Delete carrier "${name}"?`, message: linked ? `${linked} order${linked === 1 ? '' : 's'} reference this carrier; they keep their saved details but lose the link. This cannot be undone.` : 'This removes the carrier account and its saved details. This cannot be undone.', confirmLabel: 'Delete carrier', tone: 'danger' }))) return;
    if (slug) {
      const record = shipperQuery.data?.find(row => row.id === id);
      if (!record) return;
      try { await operations.archiveShipper(slug, record); await queryClient.invalidateQueries({ queryKey: ['operations', slug, 'shippers'] }); setSelectedCustomerForView(null); onNotification?.(`Removed carrier "${name}".`, 'success'); }
      catch (error) { onNotification?.(error instanceof Error ? error.message : 'Could not remove carrier.', 'error'); }
      return;
    }
    const updated = customers.filter((c) => c.id !== id);
    if (!persistCustomers(updated)) return;
    if (selectedCustomerForView?.id === id) {
      setSelectedCustomerForView(null);
    }
    onNotification?.(`Removed carrier "${name}".`, 'success');
  };

  const editedOnce = React.useRef<string | null>(null);
  useEffect(() => {
    if (!editCustomerId || editedOnce.current === editCustomerId) return;
    const record = customers.find(row => row.id === editCustomerId);
    if (record) { editedOnce.current = editCustomerId; handleOpenEditModal(record); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editCustomerId, customers]);
  // One hook per dialog: Edit opened from Details swaps panels, and the new panel needs its own dialog role and focus trap.
  useEntityDialog(!!selectedCustomerForView && !isModalOpen, () => setSelectedCustomerForView(null));
  useEntityDialog(isModalOpen, () => setIsModalOpen(false));

  return (
    <div className={dialogsOnly ? "contents" : "app-page app-list-page h-full w-full flex flex-col overflow-hidden font-sans"}>
      {/* HEADER BAR */}
      {dialogsOnly && <RecordDialogBoundary open={!!selectedCustomerForView || isModalOpen || !!initialCredential} pending={!!slug && shipperQuery.isPending} error={shipperQuery.error} onRetry={() => shipperQuery.refetch()} onClose={() => onDialogsClose?.()} />}
      {!dialogsOnly && <>
      <PageHeader title="Carriers" description="Carriers you dispatch for. Each one signs in with its own carrier account." actions={<>
          <Button
            type="button"
            onClick={handleOpenAddModal}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New carrier</span>
          </Button>
      </>} />

      {/* BODY CONTENT */}
      <div className="page-content flex-1 overflow-y-auto py-6 space-y-6">
        {slug && shipperQuery.isPending && <p role="status" className="text-sm text-slate-500">Loading carriers…</p>}
        {slug && shipperQuery.error && <p role="alert" className="text-sm text-rose-700">{shipperQuery.error.message}</p>}
        <ListSummary label="Carriers summary" items={[
          { label: 'Total', value: stats.total, icon: Building2 },
          { label: 'With active loads', value: stats.activeWithJobs, icon: Truck },
          { label: 'Active loads', value: stats.totalActiveJobs, icon: Package },
          { label: 'On hold', value: stats.onHold, icon: CirclePause },
        ]} />

        {/* SEARCH & FILTERS BAR */}
        <div className="app-list-toolbar">
          <SearchInput className="app-list-search"
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search carriers by name, contact, address, or email..."
          />

          <div className="app-list-filters">
            <Select
              aria-label="Filter by status"
              value={statusFilter}
              onValueChange={(v) => setStatusFilter(v as typeof statusFilter)}
              align="end"
              options={[
                { value: 'ALL', label: 'All statuses' },
                { value: 'Active', label: 'Active' },
                { value: 'On Hold', label: 'On hold' }, { value: 'Inactive', label: 'Inactive' }
              ]}
            />
          </div>
        </div>

        {/* SHIPPERS TABLE */}
        <div className="app-table-shell overflow-hidden">
          <div className="overflow-x-auto">
            <table aria-label="Carriers" className="app-table w-full text-left">
              <thead>
                <tr>
                  <th scope="col">Carrier</th>
                  <th scope="col">Contact</th>
                  <th scope="col">Address</th>
                  <th scope="col">Drivers and trucks</th>
                  <th scope="col" className="text-center">Active loads</th>
                  <th scope="col" className="text-center">Status</th>
                  <th scope="col" className="text-right">Details</th>
                </tr>
              </thead>
              <tbody>
                {filteredCustomers.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400">
                      <Building2 className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                      <p className="font-medium">No carriers found matching your criteria</p>
                      <p className="text-xs mt-1 text-slate-400">Try adjusting your search query or filters</p>
                    </td>
                  </tr>
                ) : (
                  filteredCustomers.map((customer) => (
                    <tr
                      key={customer.id}
                      className="cursor-pointer"
                      onClick={() => view(customer)}
                    >
                      {/* Customer Name & Code */}
                      <td>
                        <div className="flex items-center gap-3">
                          <div aria-hidden="true" className="w-9 h-9 rounded-full bg-slate-100 text-slate-700 font-medium text-xs flex items-center justify-center shrink-0">
                            {customer.name.substring(0, 2).toUpperCase()}
                          </div>
                          <div>
                            <button type="button" className="text-left font-medium text-slate-900 hover:underline" onClick={event => { event.stopPropagation(); view(customer); }}>
                              {customer.name}
                            </button>
                            <div className="text-xs text-slate-500">
                              {customer.customerType === 'INDIVIDUAL' ? 'Individual' : customer.legalName && customer.legalName !== customer.name ? customer.legalName : 'Business'}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Contact */}
                      <td>
                        {customer.contactName && customer.contactName !== customer.name && <div className="font-medium text-slate-900">{customer.contactName}</div>}
                        <div className="text-xs text-slate-500 whitespace-nowrap mt-0.5">{formatPhone(customer.phone)}</div>
                      </td>

                      {/* Address */}
                      <td>
                        <span className="block max-w-xs truncate" title={customer.address}>{customer.address}</span>
                      </td>

                      {/* Carrier fleet */}
                      <td>{(() => { const fleet = fleetOf(customer.id); return fleet.drivers.length || fleet.trucks.length ? <>
                        <div className="font-medium text-slate-900">{fleet.drivers.length} {fleet.drivers.length === 1 ? 'driver' : 'drivers'} · {fleet.trucks.length} {fleet.trucks.length === 1 ? 'truck' : 'trucks'}</div>
                        <div className="max-w-xs truncate text-xs text-slate-500" title={[...fleet.drivers, ...fleet.trucks].join(', ')}>{[...fleet.drivers, ...fleet.trucks.map(unit => `Truck ${unit}`)].join(' · ')}</div>
                      </> : <span className="text-slate-400">No drivers yet</span>; })()}</td>

                      {/* Active Orders */}
                      <td className="text-center tabular-nums">
                        {activeOrderCount(customer.id) > 0 ? activeOrderCount(customer.id) : <span className="text-slate-400">-</span>}
                      </td>

                      {/* Status */}
                      <td className="text-center">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                            customer.status === 'Preferred'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : customer.status === 'Active'
                              ? 'bg-app-accent-soft text-app-accent border-app-accent/20'
                              : customer.status === 'On Hold'
                              ? 'bg-amber-50 text-amber-700 border-amber-200'
                              : 'bg-slate-100 text-slate-700 border-slate-200'
                          }`}
                        >
                          {customer.status}
                        </span>
                      </td>

                      {/* Details */}
                      <td className="text-right" onClick={(e) => e.stopPropagation()}>
                        <button type="button" onClick={() => view(customer)} className="app-icon-button" title="Open details" aria-label={`Open ${customer.name} details`}><Ellipsis className="w-4 h-4" /></button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>


      </>}

      {/* SHIPPER DETAILS DIALOG */}
      {selectedCustomerForView && (
        <Dialog size="md" onClose={() => setSelectedCustomerForView(null)}>
          <DialogHeader onClose={() => setSelectedCustomerForView(null)}
            leading={<div className="w-10 h-10 rounded-full bg-slate-100 text-slate-700 font-medium text-sm flex items-center justify-center shrink-0">{selectedCustomerForView.name.substring(0, 2).toUpperCase()}</div>}
            title={selectedCustomerForView.name} description={<span className="font-mono">{selectedCustomerForView.code}</span>} />
          <DialogBody className="app-sections">
            <Tabs key={selectedCustomerForView.id} label="Carrier information" onActiveChange={setDetailsTab} items={[
              { id: 'details', label: 'Details', content: <>
            <div className="flex flex-wrap items-center gap-2">
              <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                selectedCustomerForView.status === 'Preferred'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : selectedCustomerForView.status === 'Active'
                  ? 'bg-app-accent-soft text-app-accent border-app-accent/20'
                  : selectedCustomerForView.status === 'On Hold'
                  ? 'bg-amber-50 text-amber-700 border-amber-200'
                  : 'bg-slate-100 text-slate-700 border-slate-200'
              }`}>
                {selectedCustomerForView.status}
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200">
                {selectedCustomerForView.customerType === 'INDIVIDUAL' ? 'Individual' : 'Business'}
              </span>
            </div>


            <section className="space-y-3" aria-label="Contact information">
              <h4 className="app-section-title">Contact information</h4>
              <ReadFields values={{
                ...(selectedCustomerForView.customerType !== 'INDIVIDUAL' && selectedCustomerForView.legalName ? { 'Company name': selectedCustomerForView.legalName } : {}),
                ...(selectedCustomerForView.contactName && selectedCustomerForView.contactName !== selectedCustomerForView.name ? { 'Primary contact': selectedCustomerForView.contactName } : {}),
                Phone: phoneHref(selectedCustomerForView.phone) ? <a href={phoneHref(selectedCustomerForView.phone)} className="hover:underline">{formatPhone(selectedCustomerForView.phone)}</a> : formatPhone(selectedCustomerForView.phone) || 'Phone unavailable',
                Email: <a href={`mailto:${selectedCustomerForView.email}`} className="hover:underline">{selectedCustomerForView.email}</a>,
                'Primary facility address': selectedCustomerForView.address,
              }} />
            </section>

            <section className="space-y-3" aria-label="Driver assignment">
              <h4 className="app-section-title">Driver assignment</h4>
              <ReadFields values={{ 'Assigned driver': selectedCustomerForView.assignedDriverId ? driverOptions.find(d => d.value === selectedCustomerForView.assignedDriverId)?.label ?? selectedCustomerForView.assignedDriverName ?? 'Saved driver (unavailable)' : 'No assigned driver' }} />
            </section>

            <section className="space-y-3" aria-label="Pricing relationship">
              <h4 className="app-section-title">Pricing relationship</h4>
              <ReadFields values={{ 'Rate cards': cardNames(selectedCustomerForView) ?? `Default (${defaultCardName})`,
                'Default rate card': cardName(shipperRateCardIds(selectedCustomerForView)[0] ?? null) ?? defaultCardName }} />
            </section>

            {selectedCustomerForView.notes && (
              <section className="space-y-3" aria-label="Dispatch & receiving notes">
                <h4 className="app-section-title">Dispatch & receiving notes</h4>
                <p className="text-sm text-slate-700 whitespace-pre-wrap break-words">{selectedCustomerForView.notes}</p>
              </section>
            )}

              </> },
              { id: 'orders', label: 'Orders', content: <>
            <p aria-label="Carrier order summary" className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
              <span>Total volume <strong className="ml-1 font-semibold text-slate-800">{jobs.filter(j => j.customerId === selectedCustomerForView.id).length}</strong></span>
              <span>Active on road <strong className="ml-1 font-semibold text-slate-800">{activeOrderCount(selectedCustomerForView.id)}</strong></span>
            </p>
            <section className="space-y-3 rounded-none border-0 shadow-none" aria-label="Order history">
              <h4 className="app-section-title">Order history</h4>
              {jobs.filter(j => j.customerId === selectedCustomerForView.id).length === 0 && <p className="text-sm text-slate-500">No linked orders yet.</p>}
              <div className="divide-y divide-slate-100 rounded-none border-0 shadow-none">
                {jobs.filter(j => j.customerId === selectedCustomerForView.id).map(j => (
                  <button key={j.id} type="button" aria-label={`${j.jobNumber} · ${j.lifecycleStatus ? ORDER_LIFECYCLE_LABELS[j.lifecycleStatus] : j.statusLabel}`} onClick={() => onSelectJob?.(j.jobNumber)} className="app-shipper-order-row flex w-full items-center gap-4 rounded-md border-0 px-4 py-3 text-left shadow-none transition-colors hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2"><span className="text-sm font-semibold text-slate-900">{j.jobNumber}</span><span className="text-xs text-slate-500">{j.lifecycleStatus ? ORDER_LIFECYCLE_LABELS[j.lifecycleStatus] : j.statusLabel}</span></div>
                      <p className="truncate text-sm text-slate-600">{j.pickupAddress || 'Pickup unavailable'} → {j.dropoffAddress || 'Delivery unavailable'}</p>
                      <p className="text-xs text-slate-500">{dateTime(j.scheduledTime) || 'Not scheduled'} · {j.serviceLevel || j.jobType}</p>
                    </div>
                    <ExternalLink className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                  </button>
                ))}
              </div>
            </section>

              </> },
              { id: 'messages', label: 'Messages', hidden: !slug, keepMounted: false, content: slug && <CompanyChatPanel slug={slug} shipperId={selectedCustomerForView.id} timeZone={timeZone} /> },
            ]} />
          </DialogBody>
          {detailsTab === 'details' && (
            <DialogFooter>
              <Button type="button" onClick={() => { handleOpenEditModal(selectedCustomerForView); setSelectedCustomerForView(null); }}><Edit2 /> Edit</Button>
            </DialogFooter>
          )}
        </Dialog>
      )}

      {initialCredential && <Dialog size="md" onClose={() => setInitialCredential(null)}><DialogHeader title="Carrier account created" onClose={() => setInitialCredential(null)} /><DialogBody className="space-y-3 text-sm"><p>Give these login details to {initialCredential.name}. The password is shown only once.</p><p><strong>Email:</strong> {initialCredential.email}</p><p><strong>Initial password:</strong> <code>{initialCredential.password}</code></p></DialogBody></Dialog>}

      {/* ADD / EDIT SHIPPER MODAL */}
      {/* Company workspace: the freight carrier form. The browser store keeps the older shipper form. */}
      {isModalOpen && slug && (!editingCustomer || shipperQuery.data?.some(row => row.id === editingCustomer.id)) && <CarrierForm key={editingCustomer?.id ?? 'new'} slug={slug} carrier={editingCustomer ? shipperQuery.data!.find(row => row.id === editingCustomer.id)! : null}
        standardFee={companyQuery.data?.data.dispatch_fee_percent ?? null} unit={companyQuery.data?.data.distance_unit === 'mi' ? 'mi' : 'km'}
        onClose={() => setIsModalOpen(false)} onSaved={(saved, created) => {
          setIsModalOpen(false);
          void queryClient.invalidateQueries({ queryKey: ['operations', slug, 'shippers'] });
          if (created && saved.initial_password) setInitialCredential({ name: saved.name, email: saved.email, password: saved.initial_password });
          else onNotification?.(`Saved carrier "${saved.name}".`, 'success');
        }} />}
      {isModalOpen && !slug && (
        <Dialog size="form" onClose={() => setIsModalOpen(false)}>
          <DialogHeader onClose={() => setIsModalOpen(false)} title={editingCustomer ? 'Edit carrier' : 'New carrier'} />
          <DialogBody className="space-y-5">
            <form id="shipper-form" onSubmit={handleSaveCustomer} className="space-y-5">
              <FormSection title="Carrier" description="The email is the portal login and receives quotes and updates.">
                <label className="block"><span className="app-label">Carrier name</span><input type="text" required placeholder="e.g. Alex Morgan" value={formData.name || ''} onChange={(e) => setFormData({ ...formData, name: e.target.value })} className="app-input w-full" /></label>
                <div><span className="app-label">Carrier type</span><Select aria-label="Carrier type" className="w-full" value={formData.customerType ?? 'BUSINESS'} onValueChange={(v) => setFormData({ ...formData, customerType: v as Customer['customerType'] })} options={[{ value: 'BUSINESS', label: 'Business' }, { value: 'INDIVIDUAL', label: 'Individual' }]} /></div>
                {formData.customerType !== 'INDIVIDUAL' && <label className="block sm:col-span-2"><span className="app-label">Company name</span><input type="text" required placeholder="e.g. Pacific Fresh Logistics" value={formData.legalName || ''} onChange={(e) => setFormData({ ...formData, legalName: e.target.value })} className="app-input w-full" /></label>}
                <label className="block"><span className="app-label">Phone</span><ContactInput type="tel" placeholder="(604) 555-0100" value={formData.phone || ''} onChange={(e) => setFormData({ ...formData, phone: e.target.value })} className="app-input w-full" /></label>
                <label className="block"><span className="app-label">Email</span><ContactInput type="email" placeholder="logistics@company.ca" value={formData.email || ''} onChange={(e) => setFormData({ ...formData, email: e.target.value })} className="app-input w-full" required /></label>
                {editingCustomer && <div><span className="app-label">Status</span><Select aria-label="Carrier status" className="w-full" value={formData.status || 'Active'} onValueChange={(v) => setFormData({ ...formData, status: v as Customer['status'] })} options={[{ value: 'Active', label: 'Active' }, { value: 'On Hold', label: 'On hold' }, { value: 'Inactive', label: 'Inactive' }]} /></div>}
              </FormSection>

              <FormSection title="Location" description="Default pickup address for this carrier’s orders.">
                <div className="sm:col-span-2"><label htmlFor="shipper-warehouse-address" className="app-label">Warehouse address</label><AddressAutocomplete id="shipper-warehouse-address" aria-label="Warehouse address" placeholder="e.g. 1420 Derwent Way, Delta, BC V3M 6M7" value={formData.address || ''} includeCoordinates onChange={(address, selected) => { setFormData(current => ({ ...current, address })); setWarehouseCoordinates(selected); }} className="app-input w-full" /></div>
              </FormSection>

              <FormSection title="Billing" description={chosenCardIds.length > 1 ? 'One rate card per load size. The default prices any other size and can be changed per order.' : 'One rate card per load size. Set a card’s size in Settings → Rate cards.'}>
                <div className="sm:col-span-2"><span className="app-label">Rate cards</span><MultiSelect aria-label="Carrier rate cards" className="w-full" value={chosenCardIds} onValueChange={(picked) => { const ids = withDefaultCard(pickCards(picked), chosenCardIds[0]); setFormData({ ...formData, rateCardIds: ids, rateCardId: ids[0] ?? null }); }} options={cardGroups} /></div>
                {chosenCardIds.length > 1 && <div className="sm:col-span-2"><span className="app-label">Default rate card</span><Select aria-label="Default rate card" className="w-full" value={chosenCardIds[0]} onValueChange={(id) => { const ids = withDefaultCard(chosenCardIds, id); setFormData({ ...formData, rateCardIds: ids, rateCardId: ids[0] ?? null }); }} options={chosenCardIds.map(id => ({ value: id, label: `${cardName(id) ?? defaultCardName} (${cardSize(id)})` }))} /></div>}
              </FormSection>

              <FormSection title="Driver assignment" description="New orders go to this driver; auto dispatch waits until they’re available.">
                <div className="sm:col-span-2">
                  <span className="app-label">Assigned driver</span>
                  <Select aria-label="Assigned driver" className="w-full" value={formData.assignedDriverId ?? ''}
                    disabled={!!slug && driverQuery.isPending}
                    onValueChange={value => setFormData({ ...formData, assignedDriverId: value || null })}
                    options={[{ value: '', label: 'No assigned driver' }, ...driverOptions,
                      ...(formData.assignedDriverId && !driverOptions.some(d => d.value === formData.assignedDriverId)
                        ? [{ value: formData.assignedDriverId, label: `${formData.assignedDriverName ?? 'Saved driver'} (unavailable)` }] : [])]} />
                  {slug && driverQuery.isPending && <p role="status" className="mt-1 text-xs text-slate-500">Loading drivers…</p>}
                  {slug && driverQuery.error && <p role="alert" className="mt-1 text-xs text-rose-700">Could not load drivers. <ActionButton type="button" className="underline" onClick={() => driverQuery.refetch()}>Retry</ActionButton></p>}
                </div>
              </FormSection>

              <FormSection title="Discount" description="Applies to freight, service charge, minimum and vehicle surcharge. Never to fuel, accessorials, fees or tax.">
                <div className="sm:col-span-2"><DiscountEditor value={formData.discount ?? EMPTY_PRICING_RELATIONSHIP.discount} onChange={discount => setFormData({ ...formData, discount })} /></div>
              </FormSection>

              <FormSection title="Instructions">
                <label className="block sm:col-span-2"><span className="app-label">Pickup & delivery notes</span><textarea rows={3} placeholder="Gate access, paperwork or receiving details…" value={formData.notes || ''} onChange={(e) => setFormData({ ...formData, notes: e.target.value })} className="app-input w-full" /></label>
              </FormSection>
            </form>
            {slug && editingCustomer && <DirectoryPasswordForm key={editingCustomer.id} slug={slug} kind="shipper" record={shipperQuery.data?.find(row => row.id === editingCustomer.id)} />}
          </DialogBody>
          <DialogFooter><Button loading={handleSaveCustomerAction.pending} type="submit" form="shipper-form">{editingCustomer ? 'Save changes' : 'Create carrier'}</Button></DialogFooter>
        </Dialog>
      )}
    </div>
  );
};
