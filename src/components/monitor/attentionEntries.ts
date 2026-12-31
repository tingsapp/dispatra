import type { NeedsAttentionItem } from '../../types';

export function attentionEntries(items: NeedsAttentionItem[]) {
  return items.map(item => ({ id: item.id, at: Date.parse(item.at ?? '') || 0, item })).sort((a, b) => b.at - a.at || a.id.localeCompare(b.id));
}
