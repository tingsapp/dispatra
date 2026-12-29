/** Canonical paths inside a dispatch company's workspace. */
export const PAGE_PATHS: Record<string, string> = {
  monitor: '/',
  jobs: '/orders',
  messages: '/chat',
  drivers: '/drivers',
  vehicles: '/trucks',
  customers: '/carriers',
  brokers: '/brokers',
  invoices: '/invoices',
  reports: '/analytics',
  'rate-cards': '/settings',
  integrations: '/integrations',
  profile: '/profile',
  subscription: '/subscription',
  help: '/help',
};

/** First path segments that can never be a company slug (keep in sync with the API's reserved slugs). */
export const RESERVED_SLUGS = ['admin', 'platform', 'prototype', 'api', 'assets', 'static', 'app', 'health', 'ready', 'login', 'signup', 'plans', 'customer', 'dispatch',
  'shipper', 'driver', 'www', 'pricing', 'about', 'how-it-works', 'contact', 'blog', 'help', 'docs', 'terms', 'privacy', 'support'];
const RESERVED = new Set(RESERVED_SLUGS);
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const trim = (path: string) => path.replace(/\/+$/, '') || '/';

export function companySlugForPath(pathname: string): string | undefined {
  const first = pathname.split('/')[1];
  return first && SLUG.test(first) && !RESERVED.has(first) ? first : undefined;
}

export function pageForPath(pathname: string): string | undefined {
  const path = trim(pathname);
  const slug = companySlugForPath(path);
  if (!slug) return undefined;
  const prefix = `/${slug}`;
  const suffix = path.slice(prefix.length) || '/';
  if (suffix === '/settings/company') return 'profile';
  if (suffix === '/settings/pricing' || suffix === '/pricing') return 'rate-cards';
  // Paths from before the freight desk.
  if (suffix === '/shippers') return 'customers';
  if (suffix === '/vehicles') return 'vehicles';
  if (suffix === '/statements') return 'invoices';
  return Object.keys(PAGE_PATHS).find(page => PAGE_PATHS[page] === suffix);
}

export function pathForPage(page: string, pathname: string): string | undefined {
  const path = PAGE_PATHS[page];
  if (path === undefined) return undefined;
  const slug = companySlugForPath(pathname);
  return slug ? `/${slug}${path}` : undefined;
}

export const companySlugForCurrentPath = () => companySlugForPath(typeof location === 'undefined' ? '' : location.pathname);

/** One destination mapping shared by sign-in and the public workspace entry. */
export const roleHome = (slug: string, role: string) => role === 'SHIPPER' ? `/${slug}/shipper` : role === 'DRIVER' ? `/${slug}/driver` : `/${slug}/`;
