import { usePendingAction } from '../ui/usePendingAction';
import { loadBillingConfig } from '../../lib/billingStorage';
import { Button } from '../ui/button';
import { Dialog, DialogHeader } from '../ui/Dialog';
import React, { useEffect, useState } from 'react';
import { DeliveryService } from '../../types/simplePricing';
import { useEntityDialog } from '../entities/useEntityDialog';
import { fieldClass, labelClass } from '../settings/BillingFields';
import { Select } from '../ui/Select';
import { WINDOW_HOUR_OPTIONS, windowText } from '../../lib/serviceWindow';

interface ServiceModalProps {
  isOpen: boolean;
  onClose: () => void | Promise<void>;
  onSave: (service: DeliveryService) => void | Promise<void>;
  initialService?: DeliveryService | null;
}

export const ServiceModal: React.FC<ServiceModalProps> = ({
  isOpen,
  onClose,
  onSave,
  initialService
}) => {
  useEntityDialog(isOpen, onClose);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [charge, setCharge] = useState('0');
  const [windowHours, setWindowHours] = useState('');
  const currency = loadBillingConfig().quoteSettings.currency;

  useEffect(() => {
    if (initialService) {
      setName(initialService.name);
      setDescription(initialService.description);
      setCharge(initialService.additionalCharge == null ? '' : String(initialService.additionalCharge));
      setWindowHours(initialService.windowHours ? String(initialService.windowHours) : '');
    } else {
      setName('');
      setDescription('');
      setCharge('0');
      setWindowHours('');
    }
  }, [initialService, isOpen]);

  const saveAction = usePendingAction();

  if (!isOpen) return null;
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const additionalCharge = Number(charge);
    if (!name.trim() || !charge.trim() || !Number.isFinite(additionalCharge) || additionalCharge < 0 || Math.abs(additionalCharge * 100 - Math.round(additionalCharge * 100)) > 0.000001) return;

    const service: DeliveryService = {
      ...initialService,
      id: initialService?.id || `srv_${Date.now()}`,
      code: initialService?.code || name.trim().toUpperCase().replace(/[^A-Z0-9]+/g, '_').slice(0, 24),
      name: name.trim(),
      description: description.trim(),
      additionalCharge,
      defaultMultiplier: initialService?.defaultMultiplier ?? 1,
      exclusiveVehicle: initialService?.exclusiveVehicle ?? false,
      windowHours: windowHours ? Number(windowHours) : null,
      active: initialService?.active ?? true
    };

    await onSave(service);
    onClose();
  };

  return (
    <Dialog size="form" onClose={onClose}>
      <DialogHeader onClose={onClose} closeLabel="Close service form" title={initialService ? 'Edit Delivery Service' : 'Add New Delivery Service'} description="Service details and a fixed charge per order." />
        <form onSubmit={event => { event.preventDefault(); void saveAction.run(() => handleSubmit(event)); }} className="app-dialog-body space-y-5">
          <div>
            <label htmlFor="service-name" className={labelClass}>Service Name <span className="text-rose-500">*</span></label>
            <input id="service-name" aria-label="Service name" type="text" required value={name} onChange={event => setName(event.target.value)} placeholder="e.g., Rush Delivery" className={fieldClass} />
          </div>

          <div>
            <label htmlFor="service-charge" className={labelClass}>Additional charge ({currency})</label>
            <input id="service-charge" type="number" min="0" step="0.01" required value={charge} onChange={event => setCharge(event.target.value)} aria-describedby="service-charge-help" placeholder="Set charge" className={fieldClass} />
            <p id="service-charge-help" className="text-xs text-slate-500 mt-1">Added once per order to every rate card. Enter 0 for no additional charge.</p>
            {initialService && initialService.additionalCharge == null && <p role="status" className="text-xs text-amber-700 mt-1">Set a fixed amount to replace the previous multiplier before pricing new orders.</p>}
          </div>

          <div>
            <label className={labelClass}>Time window</label>
            <Select aria-label="Time window" className="w-full" value={windowHours} onValueChange={setWindowHours} options={[{ value: '', label: windowText(null) }, ...WINDOW_HOUR_OPTIONS.map(hours => ({ value: String(hours), label: windowText(hours) }))]} />
            <p className="text-xs text-slate-500 mt-1">{windowHours ? `An order’s delivery time is its pickup time plus ${windowHours} hour${windowHours === '1' ? '' : 's'} and can’t be edited.` : 'Pickup and delivery times are optional. An order with no pickup time is ready when it’s placed.'}</p>
          </div>

          <div>
            <label htmlFor="service-description" className={labelClass}>Description</label>
            <textarea id="service-description" aria-label="Description"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Briefly describe this service..."
              className={`${fieldClass} resize-none`}
            />
          </div>

          <div data-popup-actions className="flex flex-wrap items-center justify-end gap-2 pt-2">
            <Button loading={saveAction.pending}
              type="submit"
              className="app-action app-primary px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-full shadow-xs transition-colors"
            >
              {initialService ? 'Save Changes' : 'Create Service'}
            </Button>
          </div>
        </form>
    </Dialog>
  );
};
