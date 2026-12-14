import React, { useMemo, useState } from 'react';
import { BookOpen, CheckCircle2, ChevronDown, ExternalLink, HelpCircle, Mail, MessageSquare } from 'lucide-react';
import { PageHeader } from '../components/layout/PageHeader';
import { Button } from '../components/ui/button';
import { SearchInput } from '../components/ui/SearchInput';
import { Select } from '../components/ui/Select';
import type { Notify } from '../components/ui/popupFeedback';
import { DISPATRA_CONTACT_EMAIL } from '../lib/dispatraContact';
import { useWorkspaceAccount } from '../portal/WorkspaceAccount';
import { HELP_GUIDES, HELP_TOPIC_OPTIONS, SUPPORT_PRIORITY_OPTIONS, SUPPORT_TOPIC_OPTIONS } from './helpContent';

interface HelpSupportPageProps {
  onNotification?: Notify;
}

export const HelpSupportPage: React.FC<HelpSupportPageProps> = ({ onNotification }) => {
  const workspace = useWorkspaceAccount();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [expandedFaqId, setExpandedFaqId] = useState<string | null>(HELP_GUIDES[0].id);

  const [supportTopic, setSupportTopic] = useState<string>(SUPPORT_TOPIC_OPTIONS[0].value);
  const [supportPriority, setSupportPriority] = useState<string>(SUPPORT_PRIORITY_OPTIONS[0].value);
  const [subject, setSubject] = useState('');
  const [details, setDetails] = useState('');
  const [draftLink, setDraftLink] = useState<string | null>(null);

  const filteredFaqs = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return HELP_GUIDES.filter(faq => {
      const matchesCategory = selectedCategory === 'all' || faq.category === selectedCategory;
      const matchesSearch = !query
        || faq.question.toLowerCase().includes(query)
        || faq.answer.toLowerCase().includes(query)
        || faq.categoryLabel.toLowerCase().includes(query);
      return matchesCategory && matchesSearch;
    });
  }, [searchQuery, selectedCategory]);

  const companyName = workspace?.settings.data.company_name || workspace?.account.organization?.name;
  const signedInAs = workspace?.account.login_id;

  const buildMailto = (nextSubject: string, nextDetails: string) => {
    const header = [
      companyName ? `Company: ${companyName}` : null,
      signedInAs ? `Account: ${signedInAs}` : null,
      `Topic: ${supportTopic}`,
      `Priority: ${supportPriority}`,
    ].filter(Boolean).join('\n');
    const body = `${header}\n\n${nextDetails.trim()}`;
    return `mailto:${DISPATRA_CONTACT_EMAIL}?subject=${encodeURIComponent(`[${supportPriority}] ${nextSubject.trim()}`)}&body=${encodeURIComponent(body)}`;
  };

  const handlePrepareEmail = (event: React.FormEvent) => {
    event.preventDefault();
    if (!subject.trim() || !details.trim()) {
      onNotification?.('Enter a subject and details before contacting support.', 'warning');
      return;
    }
    setDraftLink(buildMailto(subject, details));
    onNotification?.(`Support email draft ready for ${DISPATRA_CONTACT_EMAIL}.`, 'success');
  };

  const hasFilters = Boolean(searchQuery.trim() || selectedCategory !== 'all');

  return (
    <div className="app-page app-page-reading h-full w-full flex flex-col overflow-hidden font-sans">
      <PageHeader
        title="Help & support"
        description="Operational guides, common questions and ways to reach Dispatra."
        actions={(
          <Button asChild>
            <a href="/contact">
              <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Message Dispatra</span>
            </a>
          </Button>
        )}
      />

      <main className="page-content flex-1 overflow-y-auto py-6 space-y-6">
        {/* QUICK SUPPORT CHANNELS */}
        <section aria-label="Support channels" className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <a
            href="/contact"
            className="group rounded-xl border border-slate-200/90 bg-white p-4 text-left transition-colors hover:border-slate-300 hover:bg-slate-50/50 focus-visible:outline-2 focus-visible:outline-app-accent focus-visible:outline-offset-2"
          >
            <div className="mb-2.5 flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700 group-hover:bg-slate-900 group-hover:text-white transition-colors">
              <MessageSquare className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="text-sm font-medium text-slate-900">Support chat</div>
            <p className="mt-1 text-xs leading-5 text-slate-500">Message the Dispatra team on our contact page.</p>
          </a>

          <a
            href="/docs/integrations"
            target="_blank"
            rel="noopener noreferrer"
            className="group rounded-xl border border-slate-200/90 bg-white p-4 text-left transition-colors hover:border-slate-300 hover:bg-slate-50/50 focus-visible:outline-2 focus-visible:outline-app-accent focus-visible:outline-offset-2"
          >
            <div className="mb-2.5 flex items-center justify-between">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700 group-hover:bg-slate-900 group-hover:text-white transition-colors">
                <BookOpen className="h-4 w-4" aria-hidden="true" />
              </span>
              <ExternalLink className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            </div>
            <div className="text-sm font-medium text-slate-900">
              Integrations &amp; API guide<span className="sr-only"> (opens in a new tab)</span>
            </div>
            <p className="mt-1 text-xs leading-5 text-slate-500">Connect an external TMS, configure webhooks and review API docs.</p>
          </a>

          <a
            href={`mailto:${DISPATRA_CONTACT_EMAIL}`}
            className="group rounded-xl border border-slate-200/90 bg-white p-4 text-left transition-colors hover:border-slate-300 hover:bg-slate-50/50 focus-visible:outline-2 focus-visible:outline-app-accent focus-visible:outline-offset-2"
          >
            <div className="mb-2.5 flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700 group-hover:bg-slate-900 group-hover:text-white transition-colors">
              <Mail className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="text-sm font-medium text-slate-900">Email support</div>
            <p className="mt-1 text-xs leading-5 text-slate-500 truncate">{DISPATRA_CONTACT_EMAIL}</p>
          </a>
        </section>

        {/* OPERATIONAL GUIDES */}
        <section aria-labelledby="help-guides-heading" className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <SearchInput
              aria-label="Search help articles"
              placeholder="Search guides and answers…"
              value={searchQuery}
              onChange={setSearchQuery}
              className="min-w-0 flex-1"
            />
            <Select
              aria-label="Help topic"
              value={selectedCategory}
              onValueChange={setSelectedCategory}
              align="end"
              className="w-full sm:w-52 shrink-0"
              options={[...HELP_TOPIC_OPTIONS]}
            />
          </div>

          <div className="rounded-xl border border-slate-200/90 bg-white overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
              <h2 id="help-guides-heading" className="app-section-title text-slate-900">
                Operational guides ({filteredFaqs.length})
              </h2>
              {hasFilters && (
                <button
                  type="button"
                  onClick={() => { setSearchQuery(''); setSelectedCategory('all'); }}
                  className="text-xs font-medium text-app-accent hover:underline"
                >
                  Reset filters
                </button>
              )}
            </div>

            {filteredFaqs.length === 0 ? (
              <div className="px-5 py-10 text-center space-y-2">
                <HelpCircle className="w-7 h-7 text-slate-300 mx-auto" aria-hidden="true" />
                <p className="text-sm font-medium text-slate-800">No matching articles found</p>
                <p className="text-xs text-slate-500">
                  Try another search term, switch topics or reach out to Dispatra below.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {filteredFaqs.map(faq => {
                  const isExpanded = expandedFaqId === faq.id;
                  return (
                    <div key={faq.id}>
                      <button
                        type="button"
                        onClick={() => setExpandedFaqId(prev => (prev === faq.id ? null : faq.id))}
                        aria-expanded={isExpanded}
                        aria-controls={`help-answer-${faq.id}`}
                        className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-app-accent"
                      >
                        <span className="text-sm font-medium text-slate-900">{faq.question}</span>
                        <span className="flex items-center gap-3 shrink-0">
                          <span className="hidden sm:inline text-xs text-slate-400">{faq.categoryLabel}</span>
                          <ChevronDown
                            className={`h-4 w-4 text-slate-400 transition-transform duration-150 ${isExpanded ? 'rotate-180 text-slate-700' : ''}`}
                            aria-hidden="true"
                          />
                        </span>
                      </button>
                      {isExpanded && (
                        <div id={`help-answer-${faq.id}`} className="px-5 pb-5 pt-0.5 text-sm leading-6 text-slate-600">
                          {faq.answer}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* CONTACT SUPPORT FORM */}
        <section aria-labelledby="help-contact-heading" className="rounded-xl border border-slate-200/90 bg-white p-6 space-y-5">
          <div>
            <h2 id="help-contact-heading" className="app-section-title text-slate-900">Send a support request</h2>
            <p className="mt-1 text-xs text-slate-500">
              Prepare an email to {DISPATRA_CONTACT_EMAIL} with your workspace details, or message us on the contact page.
            </p>
          </div>

          {draftLink && (
            <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50/80 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-xs text-emerald-900">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="font-medium">Support email draft prepared</p>
                  <p className="mt-0.5 text-emerald-800">Open your email app to send it to {DISPATRA_CONTACT_EMAIL}.</p>
                </div>
              </div>
              <Button asChild size="sm" variant="outline" className="shrink-0 bg-white">
                <a href={draftLink}><Mail className="h-3.5 w-3.5" aria-hidden="true" />Open email draft</a>
              </Button>
            </div>
          )}

          <form onSubmit={handlePrepareEmail} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="app-label">Topic</label>
                <Select
                  aria-label="Support topic"
                  className="w-full"
                  value={supportTopic}
                  onValueChange={setSupportTopic}
                  options={[...SUPPORT_TOPIC_OPTIONS]}
                />
              </div>
              <div>
                <label className="app-label">Priority</label>
                <Select
                  aria-label="Priority"
                  className="w-full"
                  value={supportPriority}
                  onValueChange={setSupportPriority}
                  options={[...SUPPORT_PRIORITY_OPTIONS]}
                />
              </div>
            </div>

            <div>
              <label htmlFor="help-support-subject" className="app-label">Subject</label>
              <input
                id="help-support-subject"
                type="text"
                value={subject}
                onChange={e => { setSubject(e.target.value); setDraftLink(null); }}
                placeholder="Short summary of your question or issue"
                className="app-input w-full"
              />
            </div>

            <div>
              <label htmlFor="help-support-details" className="app-label">Details</label>
              <textarea
                id="help-support-details"
                rows={4}
                value={details}
                onChange={e => { setDetails(e.target.value); setDraftLink(null); }}
                placeholder="Include order numbers, driver or vehicle IDs, and what you expected to happen."
                className="app-input w-full resize-y"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <span className="text-xs text-slate-500">
                {signedInAs ? `Signed in as ${signedInAs}` : `Support email: ${DISPATRA_CONTACT_EMAIL}`}
              </span>
              <div className="flex items-center gap-2">
                <Button asChild variant="outline">
                  <a href="/contact">
                    <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Contact page</span>
                  </a>
                </Button>
                <Button type="submit">
                  <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Prepare email</span>
                </Button>
              </div>
            </div>
          </form>
        </section>
      </main>
    </div>
  );
};
