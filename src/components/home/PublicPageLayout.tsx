import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { BrandLogo } from '../layout/AppBrand';
import { Button } from '../ui/button';

/** Public pages have one direct contact action; account screens stay minimal. */
export function PublicHeader({ navigation = true }: { navigation?: boolean } = {}) {
  return <header className="public-header">
    <a href="/" aria-label="Dispatra home" className="inline-flex min-w-0 items-center"><BrandLogo /></a>
    {navigation && <div className="public-header-actions"><Button asChild variant="secondary" className="public-ask-button"><a href="/plans">For dispatchers</a></Button><Button asChild className="public-trial-button"><a href="/contact">Let’s talk</a></Button></div>}
  </header>;
}

export function PublicPageIntro({ eyebrow, title, description }: { eyebrow: string; title: string; description: string }) {
  return <header className="public-page-intro"><p className="home-eyebrow">{eyebrow}</p><h1>{title}</h1><p>{description}</p></header>;
}

export function PublicPageCta({ help = false }: { help?: boolean }) {
  return <section aria-labelledby="public-next-step" className="public-page-cta"><p className="home-eyebrow">Your next step</p><h2 id="public-next-step">{help ? 'Still have a question?' : 'Keep your trucks moving'}</h2><p>{help ? 'Ask Dispatra or email our team.' : 'Tell us about your trucks and lanes, or see Dispatra for dispatchers.'}</p><div><Button asChild className="hero-get-started"><a href="/contact"><span>{help ? 'Let’s talk' : 'Talk to a dispatcher'}</span><span className="hero-get-started-icon"><ArrowUpRight className="size-4" aria-hidden="true" /></span></a></Button><a href="/plans" className="home-text-link">{help ? 'Dispatra for dispatchers' : 'For dispatchers'}<ArrowRight size={14} aria-hidden="true" /></a></div></section>;
}
