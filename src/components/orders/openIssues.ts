import type { ConfirmOptions } from '../ui/ConfirmDialog';

/** A report's reason names: reason reports store "<reasons>\n\n<notes>"; older ones are free text. */
export const issueSummary = (description: string) => {
  const text = description.split('\n\n', 1)[0].trim() || 'Reported issue';
  return text.length > 120 ? `${text.slice(0, 117)}…` : text;
};

/** Open issues never block completion: the confirmation names them and completing resolves them. */
export function withOpenIssues(options: ConfirmOptions, issues: string[]): ConfirmOptions {
  if (!issues.length) return options;
  const one = issues.length === 1;
  return { ...options, items: issues,
    message: `${one ? 'This reported issue is' : `These ${issues.length} reported issues are`} still open. Make sure ${one ? 'it is' : 'they are'} resolved; completing marks ${one ? 'it' : 'them'} resolved automatically. ${options.message}` };
}
