/** Search and share metadata for public website pages. The build writes one HTML file per page from this list (vite.config.ts). */
export const SITE_URL = 'https://dispatra.com';
export type PageMeta = { path: string; title: string; description: string; heading: string };

export const PUBLIC_PAGES: PageMeta[] = [
  { path: '/', heading: 'AI that runs your dispatch while keeping you in control', title: 'Dispatra – AI dispatch software that keeps you in control', description: 'Dispatra is your AI-powered automated dispatcher. Assign orders to eligible drivers, optimize routes, and follow deliveries with your team in control.' },
  { path: '/plans', heading: 'Put AI to work on your dispatch.', title: 'Plans and pricing – Dispatra AI dispatch', description: 'Compare Dispatra plans: AI dispatch with a full delivery workspace for orders, drivers and vehicles, or automated dispatch alongside your existing TMS.' },
  { path: '/about', heading: 'AI built to do the dispatching', title: 'About Dispatra – AI built to do the dispatching', description: 'Dispatra is an AI-powered automated dispatcher. It assigns ready orders to eligible drivers and optimizes routes, with your team in control.' },
  { path: '/help', heading: 'Get to know your AI dispatcher', title: 'Help and FAQs – Dispatra', description: 'Find out how automated dispatch works, when to use manual control, how the free trial works, and which Dispatra plan fits your delivery team.' },
  { path: '/docs/integrations', heading: 'Integrations & API', title: 'Integrations and API – Dispatra', description: 'Connect Dispatra to Rose Rocket, CartonCloud, Truckbase, Tailwind TMS, AscendTMS and Samsara, or build your own connection with the Dispatra API.' },
  { path: '/contact', heading: 'Let’s talk about your dispatch', title: 'Contact Dispatra – Let’s talk about your dispatch', description: 'Ask Dispatra’s AI assistant about automated dispatch, plans and integrations, or contact our team at contact@dispatra.com.' },
  { path: '/terms', heading: 'Terms and Conditions', title: 'Terms and Conditions – Dispatra', description: 'The terms that govern your use of Dispatra’s website, company workspaces, driver applications, APIs and integrations.' },
  { path: '/privacy', heading: 'Privacy Policy', title: 'Privacy Policy – Dispatra', description: 'How Dispatra collects, uses, shares and protects personal information across its website, workspaces, driver applications and integrations.' },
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
