import { useState } from 'react';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { HomeForDispatchers, HomePortal, HomeSteps } from '../components/home/CarrierHome';
import { HomeHero } from '../components/home/HeroDispatch';
import { HomeClosing, HomeQuestions } from '../components/home/HomeQuestions';
import { PublicHeader } from '../components/home/PublicPageLayout';
import { PublicFooter } from '../components/home/PublicFooter';
import { accountWorkspace } from '../lib/workspaceEntry';
import { api } from '../portal/api';

export function PublicHome() {
  const [cache] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } }));
  return <QueryClientProvider client={cache}><HomeContent /></QueryClientProvider>;
}
function HomeContent() {
  const account = useQuery({ queryKey: ['public', 'account'], queryFn: api.me });
  const resume = account.data?.role === 'ADMIN' ? undefined : accountWorkspace(account.data);
  return <div className="public-site home-page min-h-dvh bg-app-canvas font-sans text-app-text">
    <PublicHeader navigation />
    <main>
      <HomeHero />
      <HomeSteps />
      <HomePortal />
      <HomeForDispatchers />
      <HomeQuestions />
      <HomeClosing />
    </main>
    <PublicFooter workspaceHref={resume} />
  </div>;
}
