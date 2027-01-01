import { ArrowRight, ArrowUpRight, ChevronDown } from 'lucide-react';
import { carrierFaqs } from '../../pages/publicInformation';
import { Button } from '../ui/button';
export function HomeQuestions() {
  return <section id="home-questions" aria-labelledby="home-questions-title" className="home-section home-questions">
    <div className="home-question-intro"><p className="home-eyebrow">FAQs</p><h2 id="home-questions-title">Questions from carriers</h2><p>How we work with your trucks, your drivers and your brokers.</p><a href="/contact" className="home-text-link">Ask Dispatra<ArrowRight size={14} aria-hidden="true" /></a></div>
    <div className="home-faq-list">{carrierFaqs.slice(0, 5).map(item => <details key={item.question}><summary>{item.question}<ChevronDown size={16} aria-hidden="true" /></summary><p>{item.answer}</p></details>)}<a href="/help" className="home-text-link">See all FAQs<ArrowRight size={13} aria-hidden="true" /></a></div>
  </section>;
}
export function HomeClosing() {
  return <section aria-labelledby="home-closing-title" className="home-closing"><div className="home-section"><h2 id="home-closing-title">Keep your trucks moving</h2><p>Tell us about your trucks and the lanes you run.<br />A dispatcher will get back to you.</p><div className="home-closing-actions"><Button asChild className="hero-get-started"><a href="/contact"><span>Talk to a dispatcher</span><span className="hero-get-started-icon"><ArrowUpRight className="size-4" aria-hidden="true" /></span></a></Button></div></div></section>;
}
