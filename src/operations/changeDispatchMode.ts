import { confirmDialog } from '../components/ui/ConfirmDialog';
import { api } from '../portal/api';
import type { SettingsView } from '../portal/WorkspaceAccount';

/** Confirm every mode change; the API revalidates on save. */
export async function changeDispatchMode(slug: string, current: SettingsView, mode: 'AUTO' | 'MANUAL'): Promise<SettingsView | null> {
  if (mode === current.data.dispatch_mode) return null;
  try {
    if (mode === 'AUTO') {
      if (!await confirmDialog({ title: 'Turn on auto dispatch?', message: 'New loads go to the best matching driver. You’ll be notified of each one.', confirmLabel: 'Turn on' })) return null;
    } else if (!await confirmDialog({ title: 'Turn off auto dispatch?', message: 'New loads will wait for you to assign them.', confirmLabel: 'Turn off' })) return null;
    return await api.saveCompanySettings(slug, { version: current.version, data: { ...current.data, dispatch_mode: mode } }, crypto.randomUUID());
  } catch (error) {
    if (mode === 'MANUAL') throw error;
    await confirmDialog({ title: 'Auto dispatch could not be turned on', message: error instanceof Error ? error.message : 'Try again.', confirmLabel: null, cancelLabel: null });
    return null;
  }
}
