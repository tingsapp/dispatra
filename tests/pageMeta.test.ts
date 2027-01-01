import { JSDOM } from 'jsdom';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { applyPageMeta, PUBLIC_PAGES, renderPageHtml, sitemapXml } from '../src/lib/pageMeta';
import { PUBLIC_PATHS } from '../src/lib/usePublicNavigation';

const indexHtml = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const head = (doc: Document, selector: string, attribute = 'content') => doc.head.querySelector(selector)?.getAttribute(attribute);

test('every public website page has its own short title, description and heading', () => {
  for (const page of PUBLIC_PAGES) {
    assert.ok(PUBLIC_PATHS.has(page.path), page.path);
    assert.ok(page.title.length <= 60, page.title);
    assert.ok(page.description.length >= 70 && page.description.length <= 160, page.path);
  }
  assert.equal(new Set(PUBLIC_PAGES.map(page => page.title)).size, PUBLIC_PAGES.length);
});

test('built page HTML carries the page title, description, canonical URL and no-JavaScript heading', () => {
  const page = PUBLIC_PAGES.find(item => item.path === '/help')!;
  const doc = new JSDOM(renderPageHtml(indexHtml, page)).window.document;
  assert.equal(doc.title, page.title);
  assert.equal(head(doc, 'meta[name="description"]'), page.description);
  assert.equal(head(doc, 'link[rel="canonical"]', 'href'), 'https://dispatra.com/help');
  assert.equal(head(doc, 'meta[property="og:url"]'), 'https://dispatra.com/help');
  assert.equal(head(doc, 'meta[property="og:title"]'), page.title);
  assert.match(doc.querySelector('noscript')!.innerHTML, /<h1>Questions about Dispatra<\/h1>/);
  assert.doesNotThrow(() => JSON.parse(doc.querySelector('script[type="application/ld+json"]')!.textContent!));
  assert.equal(renderPageHtml(indexHtml, PUBLIC_PAGES[0]), renderPageHtml(renderPageHtml(indexHtml, PUBLIC_PAGES[1]), PUBLIC_PAGES[0]));
});

test('client navigation updates public page tags and keeps workspaces and unknown URLs out of search', () => {
  const doc = new JSDOM(indexHtml).window.document;
  applyPageMeta('/help', doc);
  assert.equal(doc.title, 'Help and FAQs – Dispatra');
  assert.equal(head(doc, 'link[rel="canonical"]', 'href'), 'https://dispatra.com/help');
  assert.equal(head(doc, 'meta[name="robots"]'), undefined);
  applyPageMeta('/acme/orders', doc);
  assert.equal(head(doc, 'meta[name="robots"]'), 'noindex');
  assert.equal(doc.head.querySelector('link[rel="canonical"]'), null);
  applyPageMeta('/', doc);
  assert.equal(head(doc, 'meta[name="robots"]'), undefined);
  assert.equal(head(doc, 'link[rel="canonical"]', 'href'), 'https://dispatra.com/');
});

test('the sitemap lists every public page', () => {
  const xml = sitemapXml('2026-12-20');
  for (const page of PUBLIC_PAGES) assert.match(xml, new RegExp(`<loc>https://dispatra.com${page.path === '/' ? '/' : page.path}</loc>`));
  assert.equal((xml.match(/<url>/g) ?? []).length, PUBLIC_PAGES.length);
});

test('terms and privacy describe the freight dispatcher, not the old delivery software', async () => {
  const { legalPolicies, LEGAL_UPDATED } = await import('../src/pages/legalPolicies');
  const terms = [legalPolicies.terms.introduction, ...legalPolicies.terms.sections.map(s => s.text)].join(' ');
  const privacy = [legalPolicies.privacy.introduction, ...legalPolicies.privacy.sections.map(s => s.text)].join(' ');
  assert.match(terms, /We are not a freight broker/);
  assert.match(terms, /booked in the carrier’s name, under the carrier’s own operating authority/);
  assert.match(terms, /never call, email or negotiate with brokers/);
  assert.match(privacy, /factoring company/);
  for (const text of [terms, privacy]) {
    assert.doesNotMatch(text, /delivery company|email intake|extract order details|AUTO mode|shipper map|delivery business/i);
    assert.doesNotMatch(text, /\d+\s?%|percent/i);
  }
  assert.equal(LEGAL_UPDATED.iso, '2027-01-02');
});
