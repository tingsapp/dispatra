import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { ArrowRight, ArrowUpRight, Check, FileCheck2, PackageCheck, PhoneCall, Radar, ReceiptText, Smartphone } from 'lucide-react';
import { Button } from '../ui/button';

/** Illustrative hero with sample data: one load runs through dispatch on a smooth loop. Real loads stay in the workspace. */
const STAGES = [
  { label: 'Load found', note: 'Matched to truck 12, 40 km from pickup', icon: Radar, at: 0 },
  { label: 'Rate agreed', note: 'Our dispatcher confirmed $3,400 with the broker', icon: PhoneCall, at: 2.2 },
  { label: 'Booked in your name', note: 'Rate confirmation signed under your authority', icon: FileCheck2, at: 4.4 },
  { label: 'On the way', note: 'Harjit picked up in Calgary and is heading west', icon: Smartphone, at: 6.6 },
  { label: 'Delivered', note: 'Proof of delivery received in the driver app', icon: PackageCheck, at: 13.2 },
  { label: 'Invoiced', note: 'Invoice sent to the broker with BOL and POD', icon: ReceiptText, at: 15.4 },
] as const;
const CYCLE = 18.4; const DRIVE_FROM = 6.6; const DRIVE_TO = 13.2; const STILL_AT = 10.4;

/** Approximate places projected onto the 540×300 map (x ≈ longitude, y ≈ latitude). */
const project = (lon: number, lat: number): [number, number] => [Math.round(30 + (lon + 123.6) * 48), Math.round(40 + (51.6 - lat) * 95)];
const P = {
  vancouver: project(-123.12, 49.28), hope: project(-121.44, 49.38), merritt: project(-120.79, 50.11), kamloops: project(-120.33, 50.67),
  salmonArm: project(-119.28, 50.7), revelstoke: project(-118.2, 51.0), golden: project(-116.97, 51.3), banff: project(-115.57, 51.18), calgary: project(-114.07, 51.05),
  cacheCreek: project(-121.32, 50.81), lytton: project(-121.58, 50.23), vernon: project(-119.27, 50.27), kelowna: project(-119.5, 49.89), penticton: project(-119.59, 49.49),
  princeton: project(-120.51, 49.46), osoyoos: project(-119.47, 49.03), radium: project(-116.03, 50.62), cranbrook: project(-115.77, 49.51), nelson: project(-117.29, 49.49), castlegar: project(-117.66, 49.32),
};
/** Smooth curve through points (Catmull-Rom to cubic Bézier). */
function curve(points: [number, number][], tension = .5) {
  let d = `M${points[0][0]} ${points[0][1]}`;
  for (let i = 0; i < points.length - 1; i++) {
    const [p0, p1, p2, p3] = [points[i - 1] ?? points[i], points[i], points[i + 1], points[i + 2] ?? points[i + 1]];
    const c1 = [p1[0] + (p2[0] - p0[0]) * tension / 3, p1[1] + (p2[1] - p0[1]) * tension / 3];
    const c2 = [p2[0] - (p3[0] - p1[0]) * tension / 3, p2[1] - (p3[1] - p1[1]) * tension / 3];
    d += `C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0]} ${p2[1]}`;
  }
  return d;
}
const ROUTE = curve([P.calgary, P.banff, P.golden, P.revelstoke, P.salmonArm, P.kamloops, P.merritt, P.hope, P.vancouver]);
const ROADS = ([
  [P.kamloops, P.cacheCreek, P.lytton, P.hope], [P.salmonArm, P.vernon, P.kelowna, P.penticton, P.osoyoos], [P.hope, P.princeton, P.osoyoos, project(-118.4, 49.05), P.castlegar, P.nelson, P.cranbrook],
  [P.banff, P.radium, P.cranbrook, project(-115.0, 48.9)], [P.calgary, project(-113.6, 50.2), project(-113.2, 49.2)], [P.calgary, project(-113.9, 52.0)], [P.cacheCreek, project(-121.5, 52.2)],
  [P.kamloops, project(-120.0, 51.5), project(-119.6, 52.2)], [P.golden, project(-117.6, 52.2)], [P.merritt, P.kelowna],
] as [number, number][][]).map(points => curve(points));
const TOWNS: [string, [number, number], 'start' | 'end'][] = [['Hope', P.hope, 'start'], ['Kamloops', P.kamloops, 'end'], ['Revelstoke', P.revelstoke, 'end'], ['Golden', P.golden, 'end'], ['Banff', P.banff, 'start'], ['Kelowna', P.kelowna, 'start']];

const ease = (t: number) => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const clamp = (v: number) => Math.max(0, Math.min(1, v));
const stageAt = (time: number) => STAGES.reduce((found, stage, index) => time >= stage.at ? index : found, 0);

function useReducedMotion() {
  const [reduced, setReduced] = useState(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);
  useEffect(() => {
    const media = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(media?.matches ?? false);
    media?.addEventListener('change', update);
    return () => media?.removeEventListener('change', update);
  }, []);
  return reduced;
}

export function HeroDispatch() {
  const reduced = useReducedMotion();
  const [stage, setStage] = useState(() => stageAt(reduced ? STILL_AT : 0));
  const root = useRef<HTMLDivElement>(null); const route = useRef<SVGPathElement>(null); const trail = useRef<SVGPathElement>(null); const truck = useRef<SVGGElement>(null); const live = useRef<SVGGElement>(null);
  useEffect(() => {
    const line = route.current; if (!line?.getTotalLength) return;
    const length = line.getTotalLength();
    if (trail.current) trail.current.style.strokeDasharray = `${length} ${length}`;
    const draw = (time: number) => {
      const progress = ease(clamp((time - DRIVE_FROM) / (DRIVE_TO - DRIVE_FROM)));
      const point = line.getPointAtLength(progress * length);
      truck.current?.setAttribute('transform', `translate(${point.x.toFixed(2)} ${point.y.toFixed(2)})`);
      if (trail.current) trail.current.style.strokeDashoffset = `${(length * (1 - progress)).toFixed(2)}`;
      // Fade the finished run out at the end of the loop and back in at its start, so the reset is never seen.
      if (live.current) live.current.style.opacity = `${Math.min(clamp(time / .6), clamp((CYCLE - time) / .6))}`;
      setStage(stageAt(time));
    };
    if (reduced) { draw(STILL_AT); if (live.current) live.current.style.opacity = '1'; return; }
    let visible = true; let clock = 0; let last = performance.now(); let frame = 0;
    const observer = typeof IntersectionObserver === 'undefined' ? undefined : new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; });
    if (root.current) observer?.observe(root.current);
    const tick = (now: number) => {
      const delta = Math.min(.1, (now - last) / 1000); last = now;
      if (visible && !document.hidden) { clock = (clock + delta) % CYCLE; draw(clock); }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(frame); observer?.disconnect(); };
  }, [reduced]);
  return <div ref={root} className="hero-dispatch" aria-hidden="true">
    <div className="hero-glow" />
    <div className="hero-console">
      <div className="hero-console-bar"><span className="hero-live"><i />Live dispatch</span><span>Sample load · L-1042</span></div>
      <div className="hero-map">
        <MapBase />
        <svg className="hero-map-live" viewBox="10 32 530 240" preserveAspectRatio="xMidYMid slice">
          <defs><linearGradient id="hero-trail-ink" x1="1" x2="0" y1="0" y2="0"><stop offset="0" stopColor="#5b8def" /><stop offset="1" stopColor="#1a56db" /></linearGradient></defs>
          <path ref={route} d={ROUTE} className="hero-route-plan" />
          <g ref={live} className="hero-route-live">
            <path ref={trail} d={ROUTE} className="hero-route-trail" />
            <g ref={truck} transform={`translate(${P.calgary[0]} ${P.calgary[1]})`}><circle r="15" className="hero-truck-halo" /><circle r="7.5" className="hero-truck-dot" /><g className="hero-truck-tag" data-on={(stage === 3) || undefined}><rect x="-31" y="-35" width="62" height="19" rx="9.5" /><text y="-22" textAnchor="middle">Truck 12</text></g></g>
          </g>
          <MapPin at={P.calgary} label="Calgary" side="top" reached />
          <MapPin at={P.vancouver} label="Vancouver" side="top" reached={stage >= 4} />
        </svg>
      </div>
      <div className="hero-console-body">
        <div className="hero-load-head">
          <div><p className="hero-lane">Calgary, AB <ArrowRight size={18} /> Vancouver, BC</p><p className="hero-facts">973 km · Dry van 53′ · 18,000 lb</p></div>
          <div className="hero-rate"><strong>$3,400</strong><span>$3.49 / km</span></div>
        </div>
        <ol className="hero-stages" style={{ '--filled': stage / (STAGES.length - 1) } as CSSProperties}>{STAGES.map((item, index) => <li key={item.label} data-state={index < stage ? 'done' : index === stage ? 'now' : 'next'}><span className="hero-stage-dot"><Check size={11} strokeWidth={3} /></span><span className="hero-stage-label">{item.label}</span></li>)}</ol>
        <div className="hero-events">{STAGES.map((item, index) => <div key={item.label} className="hero-event" data-on={index === stage || undefined}><span className="hero-event-icon"><item.icon size={17} /></span><span><strong>{item.label}</strong>{item.note}</span></div>)}</div>
      </div>
    </div>
    <div className="hero-float hero-float--papers" data-on={(stage >= 2) || undefined}><FileCheck2 size={16} /><span><strong>Rate confirmation</strong>Signed in your name</span></div>
  </div>;
}

function MapPin({ at, label, side, reached }: { at: [number, number]; label: string; side: 'top' | 'bottom'; reached?: boolean }) {
  return <g className="hero-pin" data-reached={reached || undefined} transform={`translate(${at[0]} ${at[1]})`}>
    <circle r="6.5" /><circle r="2.5" className="hero-pin-core" />
    <text y={side === 'top' ? -14 : 22} textAnchor="middle">{label}</text>
  </g>;
}

/** Static base map: land, sea, lakes, relief, parks, highways and the provincial border. Drawn once on its own layer. */
function MapBase() {
  return <svg className="hero-map-base" viewBox="10 32 530 240" preserveAspectRatio="xMidYMid slice">
    <defs>
      <filter id="hero-relief" x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency=".022 .03" numOctaves="5" seed="8" />
        <feDiffuseLighting surfaceScale="5" lightingColor="#fff" diffuseConstant="1.05"><feDistantLight azimuth="300" elevation="38" /></feDiffuseLighting>
        <feColorMatrix type="matrix" values="0 0 0 0 .42  0 0 0 0 .4  0 0 0 0 .36  -.9 0 0 0 .78" />
      </filter>
      <radialGradient id="hero-mountains-a" cx=".5" cy=".5" r=".5"><stop offset="0" stopColor="#fff" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></radialGradient>
      <mask id="hero-mountains">
        <rect width="540" height="300" fill="#000" />
        <g fill="url(#hero-mountains-a)">
          <ellipse cx="405" cy="120" rx="70" ry="170" transform="rotate(-28 405 120)" /><ellipse cx="315" cy="150" rx="60" ry="150" transform="rotate(-10 315 150)" />
          <ellipse cx="120" cy="150" rx="70" ry="140" transform="rotate(-18 120 150)" /><ellipse cx="220" cy="90" rx="70" ry="60" opacity=".6" /><ellipse cx="230" cy="250" rx="80" ry="50" opacity=".5" />
        </g>
      </mask>
      <linearGradient id="hero-prairie" x1="0" x2="1"><stop offset="0" stopColor="#f1efe8" stopOpacity="0" /><stop offset="1" stopColor="#f3efe2" /></linearGradient>
      <linearGradient id="hero-sea" x1="0" x2="1"><stop offset="0" stopColor="#bcd8e8" /><stop offset="1" stopColor="#cfe3ee" /></linearGradient>
    </defs>
    <rect width="540" height="300" fill="#eef0ea" />
    <rect x="400" width="140" height="300" fill="url(#hero-prairie)" />
    <g fill="#dde9d5" opacity=".9">
      <path d="M392 8C410 30 420 60 433 86 420 98 402 92 394 74 386 56 380 30 392 8Z" /><path d="M356 58C366 64 376 72 380 86 370 92 356 86 350 76 348 68 350 60 356 58Z" />
      <path d="M292 78C302 74 314 80 316 90 310 98 298 98 292 92 288 86 288 80 292 78Z" /><path d="M100 120C112 112 128 118 130 132 124 142 108 142 100 134 96 128 96 124 100 120Z" />
    </g>
    <rect width="540" height="300" filter="url(#hero-relief)" mask="url(#hero-mountains)" opacity=".75" />
    <path className="hero-sea" d="M0 300V96C10 110 16 128 22 146 28 166 24 182 34 198 40 214 30 228 40 240 48 250 42 258 50 264 44 270 46 282 40 300Z" fill="url(#hero-sea)" />
    <path className="hero-sea" d="M0 0H18C14 20 20 40 12 60 8 76 2 84 0 90Z" fill="url(#hero-sea)" />
    <g className="hero-water">
      <path d="M226 160C230 176 232 196 228 214 226 226 222 236 224 242 219 236 218 222 221 206 224 190 222 174 226 160Z" />
      <path d="M226 114C236 106 246 104 256 108 252 114 244 112 238 118 244 122 248 130 246 136 240 130 234 124 226 124Z" />
      <path d="M302 124C306 146 304 170 306 192 308 210 306 226 304 238 300 226 300 208 300 190 298 168 298 146 302 124Z" />
      <path d="M350 190C354 206 354 224 350 244 348 226 346 208 350 190Z" /><path d="M318 48C328 56 336 66 340 78 334 74 324 64 318 48Z" />
      <path className="hero-river" d="M50 262C70 258 92 262 112 256 124 252 130 252 134 251 132 236 128 210 127 190 126 172 130 150 136 124 137 116 140 110 142 104" />
      <path className="hero-river" d="M142 104C160 118 174 124 187 128 200 126 214 124 226 120" />
    </g>
    <path className="hero-border" d="M318 0C330 18 344 34 360 46 372 56 380 66 390 84 400 104 410 118 424 140 438 164 448 190 458 214 468 240 476 266 486 300" />
    <text className="hero-region" x="40" y="84">BRITISH COLUMBIA</text><text className="hero-region" x="470" y="172" textAnchor="middle">ALBERTA</text>
    <g className="hero-roads">{ROADS.map(d => <path key={d} d={d} />)}</g>
    <path className="hero-highway-case" d={ROUTE} /><path className="hero-highway" d={ROUTE} />
    <g className="hero-towns">{TOWNS.map(([name, [x, y], anchor]) => <g key={name} transform={`translate(${x} ${y})`}><circle r="2.6" /><text x={anchor === 'end' ? -6 : 6} y="-5" textAnchor={anchor}>{name}</text></g>)}</g>
    <g className="hero-shield" transform={`translate(${P.revelstoke[0] + 24} ${P.revelstoke[1] - 4})`}><path d="M-7 -8H7V2C7 6 3 9 0 10 -3 9 -7 6 -7 2Z" /><text y="1.5" textAnchor="middle">1</text></g>
  </svg>;
}

export function HomeHero() {
  return <section aria-labelledby="home-title" className="hero-wrap">
    <div className="hero-backdrop" aria-hidden="true" />
    <div className="home-section hero-grid">
      <div className="hero-copy">
        <p className="home-eyebrow hero-rise" style={{ '--d': '0ms' } as CSSProperties}>Truck dispatch for carriers</p>
        <h1 id="home-title"><span className="hero-rise" style={{ '--d': '80ms' } as CSSProperties}>Your trucks loaded.</span> <span className="hero-rise hero-muted" style={{ '--d': '180ms' } as CSSProperties}>Your paperwork done.</span></h1>
        <p className="hero-description hero-rise" style={{ '--d': '280ms' } as CSSProperties}>Dispatra is the dispatch team for owner-operators and small fleets. We find loads that fit your trucks, book them in your name and take care of the paperwork, from rate confirmation to invoice.</p>
        <div className="hero-actions hero-rise" style={{ '--d': '380ms' } as CSSProperties}>
          <Button asChild className="hero-get-started"><a href="/contact"><span>Talk to a dispatcher</span><span className="hero-get-started-icon"><ArrowUpRight className="size-4" aria-hidden="true" /></span></a></Button>
          <a href="#how-it-works" className="home-text-link">How it works<ArrowRight size={14} aria-hidden="true" /></a>
        </div>
        <ul className="hero-proof hero-rise" style={{ '--d': '480ms' } as CSSProperties}>{['Booked in your name', 'People call the brokers', 'Papers handled for you'].map(item => <li key={item}><Check size={14} aria-hidden="true" />{item}</li>)}</ul>
      </div>
      <div className="hero-rise hero-visual" style={{ '--d': '240ms' } as CSSProperties}><HeroDispatch /></div>
    </div>
  </section>;
}
