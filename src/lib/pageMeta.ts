/** Search and share metadata for public website pages. The build writes one HTML file per page from this list (vite.config.ts). */
export const SITE_URL = 'https://dispatra.com';
export type PageMeta = { path: string; title: string; description: string; heading: string };

export const PUBLIC_PAGES: PageMeta[] = [
  { path: '/', heading: 'Your trucks loaded. Your paperwork done.', title: 'Dispatra – Truck dispatch for carriers and small fleets', description: 'Dispatra is a truck dispatcher for carriers. We find loads that fit your trucks, book them in your name and take care of the paperwork.' },
  { path: '/plans', heading: 'Run your dispatch desk on Dispatra.', title: 'Dispatra for dispatchers – Plans and pricing', description: 'Dispatch software for freight dispatch companies: carriers, trucks and drivers, brokers, load papers and invoicing, with a portal for every carrier.' },
  { path: '/about', heading: 'A dispatcher for carriers, not a broker', title: 'About Dispatra – A dispatcher for carriers, not a broker', description: 'Dispatra finds and books loads for owner-operators and small fleets in their own name, and builds the desk software that dispatching runs on.' },
  { path: '/help', heading: 'Questions about Dispatra', title: 'Help and FAQs – Dispatra', description: 'How Dispatra dispatches your trucks, who talks to brokers, who handles the paperwork and how the dispatch workspace works for dispatch companies.' },
  { path: '/contact', heading: 'Let’s talk about your trucks', title: 'Contact Dispatra – Talk to a dispatcher', description: 'Ask Dispatra about dispatching your trucks or the workspace for dispatchers, or email our team at contact@dispatra.com.' },
  { path: '/terms', heading: 'Terms and Conditions', title: 'Terms and Conditions – Dispatra', description: 'The terms for Dispatra’s truck dispatch service for carriers and its dispatch workspace, carrier portal, driver app and integrations.' },
  { path: '/privacy', heading: 'Privacy Policy', title: 'Privacy Policy – Dispatra', description: 'How Dispatra handles personal information for carriers, drivers, brokers and dispatch companies across its service, driver app and integrations.' },
];

export const publicPageMeta = (path: string) => PUBLIC_PAGES.find(page => page.path === path);
export const pageUrl = (path: string) => SITE_URL + (path === '/' ? '/' : path);

function setTag(doc: Document, selector: string, create: () => HTMLElement, attribute: string, value: string | null) {
  let tag = doc.head.querySelector<HTMLElement>(selector);
  if (value === null) { tag?.remove(); return; }
  if (!tag) { tag = create(); doc.head.appendChild(tag); }
  tag.setAttribute(attribute, value);
}

/** Public pages get their own title, description and canonical URL; every other path (workspaces, login, unknown URLs) is kept out of search results. */
export function applyPageMeta(path: string, doc: Document = document) {
  const page = publicPageMeta(path);
  const meta = (key: 'name' | 'property', name: string) => () => { const tag = doc.createElement('meta'); tag.setAttribute(key, name); return tag; };
  setTag(doc, 'meta[name="robots"]', meta('name', 'robots'), 'content', page ? null : 'noindex');
  setTag(doc, 'link[rel="canonical"]', () => { const tag = doc.createElement('link'); tag.rel = 'canonical'; return tag; }, 'href', page ? pageUrl(page.path) : null);
  if (!page) return;
  doc.title = page.title;
  setTag(doc, 'meta[name="description"]', meta('name', 'description'), 'content', page.description);
  setTag(doc, 'meta[property="og:title"]', meta('property', 'og:title'), 'content', page.title);
  setTag(doc, 'meta[property="og:description"]', meta('property', 'og:description'), 'content', page.description);
  setTag(doc, 'meta[property="og:url"]', meta('property', 'og:url'), 'content', pageUrl(page.path));
}

const escapeHtml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const replaceOnce = (html: string, pattern: RegExp, value: string) => {
  if (!pattern.test(html)) throw new Error(`index.html is missing ${pattern}`);
  return html.replace(pattern, (_match, before: string, after: string) => before + escapeHtml(value) + after);
};

/** The built index.html with one public page's head tags and no-JavaScript heading. */
export function renderPageHtml(html: string, page: PageMeta) {
  const url = pageUrl(page.path);
  return [
    [/(<title>)[^<]*(<\/title>)/, page.title],
    [/(<meta name="description" content=")[^"]*(")/, page.description],
    [/(<link rel="canonical" href=")[^"]*(")/, url],
    [/(<meta property="og:title" content=")[^"]*(")/, page.title],
    [/(<meta property="og:description" content=")[^"]*(")/, page.description],
    [/(<meta property="og:url" content=")[^"]*(")/, url],
    [/(<noscript><main[^>]*><h1>)[^<]*(<\/h1>)/, page.heading],
    [/(<\/h1><p>)[^<]*(<\/p>)/, page.description],
  ].reduce((result, [pattern, value]) => replaceOnce(result, pattern as RegExp, value as string), html);
}

export function sitemapXml(lastModified: string) {
  const urls = PUBLIC_PAGES.map(page => `  <url><loc>${pageUrl(page.path)}</loc><lastmod>${lastModified}</lastmod></url>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}
