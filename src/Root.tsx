import React, { lazy, Suspense, useEffect } from 'react';
import { PageLoading } from './components/ui/PageLoading';
import { applyPageMeta } from './lib/pageMeta';
import { usePublicNavigation } from './lib/usePublicNavigation';
import { PublicHome } from './pages/PublicHome';
const Signup = lazy(() => import('./pages/SignupPage'));
const Information = lazy(() => import('./pages/PublicInformationPage'));
const IntegrationGuide = lazy(() => import('./pages/IntegrationGuidePage'));
const Contact = lazy(() => import('./pages/ContactPage'));
const Legal = lazy(() => import('./pages/LegalPage'));
const VerifyEmail = lazy(() => import('./pages/VerifyEmailPage'));
const Portal = lazy(() => import('./portal/PortalApp'));
const FreightPreview = lazy(() => import('./freight/FreightPreview'));
export default function Root() {
  const publicLocation = usePublicNavigation();
  const publicPath = publicLocation.pathname;
  const publicKey = publicPath + publicLocation.search;
  useEffect(() => applyPageMeta(publicPath), [publicPath]);
  if (publicPath === '/signup/verify') return <Suspense fallback={<PageLoading>Loading verification…</PageLoading>}><VerifyEmail /></Suspense>;
  if (publicPath === '/terms' || publicPath === '/privacy') return <Suspense key={publicKey} fallback={<PageLoading>Loading policy…</PageLoading>}><Legal policy={publicPath === '/terms' ? 'terms' : 'privacy'} /></Suspense>;
  if (publicPath === '/signup') {
    location.replace(`/plans${location.search}${location.hash}`);
    return <PageLoading>Opening plans…</PageLoading>;
  }
  if (publicPath === '/plans') return <Suspense key={publicKey} fallback={<PageLoading>Loading plans…</PageLoading>}><Signup /></Suspense>;
  if (publicPath === '/about' || publicPath === '/help') return <Suspense key={publicKey} fallback={<PageLoading>Loading Dispatra…</PageLoading>}><Information page={publicPath} /></Suspense>;
  if (publicPath === '/docs/integrations') return <Suspense key={publicKey} fallback={<PageLoading>Loading integration guide…</PageLoading>}><IntegrationGuide /></Suspense>;
  if (publicPath === '/contact') return <Suspense key={publicKey} fallback={<PageLoading>Loading Let’s talk…</PageLoading>}><Contact /></Suspense>;
  if (publicPath === '/') return <PublicHome />;
  if (/^\/freight(\/|$)/.test(publicPath)) return <Suspense fallback={<PageLoading>Loading preview…</PageLoading>}><FreightPreview /></Suspense>;
  return <Suspense fallback={<PageLoading>Loading Dispatra…</PageLoading>}><Portal /></Suspense>;
}
