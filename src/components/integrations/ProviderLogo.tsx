// Official provider marks, served from public/integrations. `bleed` icons already carry their own square background.
const LOGOS: Record<string, { src: string; bleed?: boolean }> = {
  'rose-rocket': { src: '/integrations/rose-rocket.svg' },
  cartoncloud: { src: '/integrations/cartoncloud.png' },
  truckbase: { src: '/integrations/truckbase.svg', bleed: true },
  tailwind: { src: '/integrations/tailwind.png' },
  ascendtms: { src: '/integrations/ascendtms.png', bleed: true },
  samsara: { src: '/integrations/samsara.svg' },
  dat: { src: '/integrations/dat.svg', bleed: true },
  loadlink: { src: '/integrations/loadlink.png', bleed: true },
  motive: { src: '/integrations/motive.png', bleed: true },
  geotab: { src: '/integrations/geotab.svg', bleed: true },
  truckstop: { src: '/integrations/truckstop.png', bleed: true },
  '123loadboard': { src: '/integrations/123loadboard.png' },
};

export function ProviderLogo({ id, initials, className = '' }: { id: string; initials: string; className?: string }) {
  const logo = LOGOS[id];
  return <span aria-hidden="true" className={`flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white text-xs font-semibold ${className}`}>
    {logo ? <img src={logo.src} alt="" draggable={false} className={logo.bleed ? 'size-full object-cover' : 'size-full object-contain p-1'} /> : initials}
  </span>;
}
