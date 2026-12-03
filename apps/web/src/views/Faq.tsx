'use client';
import { useTranslation } from 'react-i18next';

/** "Good to know": what a Route Pass is and isn't (a set menu, not credit). Native <details>, no JS. */
export default function Faq({ className = '' }: { className?: string }) {
  const { t } = useTranslation();
  const items = t('faq.items', { returnObjects: true }) as unknown as { q: string; a: string }[];
  return (
    <section className={className}>
      <h2 className="text-2xl md:text-3xl font-display font-bold">{t('faq.title')}</h2>
      <div className="mt-5 space-y-3">
        {items.map((it) => (
          <details key={it.q} className="group rounded-2xl border border-border surface-2 p-4">
            <summary className="cursor-pointer list-none flex items-center justify-between gap-3 font-semibold min-h-11">
              {it.q}
              <span aria-hidden className="text-accent transition-transform group-open:rotate-45 text-xl leading-none">+</span>
            </summary>
            <p className="mt-2 text-sm text-muted-foreground leading-relaxed">{it.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
