import { useNavigate } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { motion } from 'framer-motion';
import { ArrowRight, MapPin, Clock, Star, Sparkles } from 'lucide-react';
import type { GeneratedRoute } from '@/data/mockData';
import { stopImage } from '@/lib/stopVisual';
import { track } from '@/lib/analytics';

// A hand-tuned sample route (full story fields) so cold traffic can feel the
// product — the 6-chapter arc, chapter titles, bridges, and the hero moment —
// without signing up first.
const DEMO: GeneratedRoute = {
  id: 'demo-lampang',
  name: 'Golden Hour Lampang',
  city: 'Lampang, Thailand',
  date: '',
  transport: 'walk',
  daypart: 'morning',
  totalDistance: '12.4 km',
  concept: "A slow day through Lampang's soul — riverside calm, heritage lanes, and craft — building to gold over the Wang River.",
  openingLine: 'The day opens quiet, with coffee steam and a town not yet awake.',
  closingLine: 'And as the iron bridge turns to gold, the day exhales — a small story, fully lived.',
  momentOfDay: 'Sunset at Ratsadaphisek Bridge — the river turned to gold.',
  stops: [
    { id: 's1', name: 'Aroma Café & Roastery', time: '08:30', category: 'Coffee', mood: 'Energizing', distance: 'Start', rating: 4.6, reviews: 892, description: 'A specialty roastery in a restored wooden shophouse — where the day begins slow.', highlights: ['single-origin', 'wooden interior'], openingHours: '07:00 – 17:00', crowdLevel: 'Quiet', imageQuery: 'coffee shop', chapterTitle: 'First Light', narrativeBridge: 'Caffeine in hand, the old town begins to stir — follow the sound of shutters opening.', routeCategory: 'commercial' },
    { id: 's2', name: 'Kad Kong Ta Walking Street', time: '09:45', category: 'Culture', mood: 'Vibrant', distance: '1.2 km', rating: 4.4, reviews: 2340, description: 'A century-old street of Sino-Portuguese facades and quiet craft.', highlights: ['heritage', 'local crafts'], openingHours: '08:00 – 18:00', crowdLevel: 'Moderate', imageQuery: 'walking street market', chapterTitle: 'Heritage Walk', narrativeBridge: 'From lived-in streets to sacred ground — the town grows still again.', routeCategory: 'culture' },
    { id: 's3', name: 'Wat Phra Kaeo Don Tao', time: '11:00', category: 'Temple', mood: 'Serene', distance: '2.1 km', rating: 4.7, reviews: 1856, description: 'One of Lampang\'s most revered temples, with a Burmese-style chapel.', highlights: ['Burmese architecture', 'peaceful grounds'], openingHours: '06:00 – 18:00', crowdLevel: 'Quiet', imageQuery: 'thai temple', chapterTitle: 'Quiet Spires', narrativeBridge: 'Reflection earns an appetite — the river is calling for lunch.', routeCategory: 'culture' },
    { id: 's4', name: 'Riverside Kitchen', time: '12:30', category: 'Food', mood: 'Relaxed', distance: '1.8 km', rating: 4.5, reviews: 1204, description: 'Farm-to-table Thai plates over the slow Wang River.', highlights: ['river view', 'local favorite'], openingHours: '10:00 – 21:00', crowdLevel: 'Moderate', imageQuery: 'riverside restaurant', chapterTitle: 'Slow Lunch', narrativeBridge: 'Well fed, wander toward the clay and kilns of Lampang\'s craft.', routeCategory: 'commercial' },
    { id: 's5', name: 'Dhanabadee Ceramic Museum', time: '14:30', category: 'Art', mood: 'Inspiring', distance: '3.2 km', rating: 4.3, reviews: 678, description: 'A living museum of Lampang\'s famous chicken-bowl ceramics.', highlights: ['workshops', 'unique souvenirs'], openingHours: '09:00 – 17:00', crowdLevel: 'Quiet', imageQuery: 'ceramic art museum', chapterTitle: 'Clay & Craft', narrativeBridge: 'Save the last light — the bridge is waiting.', routeCategory: 'commercial' },
    { id: 's6', name: 'Ratsadaphisek Bridge', time: '17:00', category: 'Viewpoint', mood: 'Magical', distance: '4.1 km', rating: 4.8, reviews: 3102, description: 'The iconic iron bridge — Lampang\'s most-photographed sunset.', highlights: ['golden hour', 'iconic landmark'], openingHours: 'Open 24h', crowdLevel: 'Busy', imageQuery: 'sunset bridge', chapterTitle: 'Golden Hush', narrativeBridge: '', routeCategory: 'hero' },
  ],
};

const Demo = () => {
  const navigate = useNavigate();
  const goSignup = (where: string) => { track('demo_signup_click', { where }); navigate('/auth'); };

  return (
    <div className="min-h-dvh bg-background text-foreground pb-28">
      <Helmet>
        <title>A sample ROUTTE — Golden Hour Lampang | Routte</title>
        <meta name="description" content="See how Routte turns a day into a 6-chapter story. A sample AI-planned route through Lampang, Thailand." />
      </Helmet>

      {/* Top bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between px-5 py-3 bg-background/80 backdrop-blur-xl border-b border-border/50">
        <button onClick={() => navigate('/')} className="font-logo text-lg tracking-[0.2em]">ROUTTE</button>
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-accent/10 text-accent text-[10px] font-bold uppercase tracking-wider">
          <Sparkles className="w-3 h-3" /> Sample
        </span>
      </header>

      <main className="mx-auto max-w-xl px-5">
        {/* Hero */}
        <motion.section initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }} className="pt-8 pb-6">
          <p className="text-[10px] font-mono-data uppercase tracking-[0.2em] text-accent mb-2">Morning · Walk · {DEMO.city}</p>
          <h1 className="text-3xl font-display font-bold leading-[1.1] tracking-tight">{DEMO.name}</h1>
          <p className="mt-3 text-base italic text-muted-foreground leading-relaxed" style={{ fontFamily: 'Georgia, serif' }}>
            {DEMO.openingLine}
          </p>
          <p className="mt-3 text-sm text-muted-foreground leading-relaxed">{DEMO.concept}</p>
          <div className="mt-4 flex items-center gap-3 text-xs text-muted-foreground">
            <span className="flex items-center gap-1"><MapPin className="w-3 h-3" />6 stops</span>
            <span>·</span><span>{DEMO.totalDistance}</span><span>·</span><span>~8 hours</span>
          </div>
        </motion.section>

        {/* Chapters */}
        <section className="space-y-4">
          {DEMO.stops.map((s, i) => {
            const isHero = s.routeCategory === 'hero';
            return (
              <div key={s.id}>
                <motion.article
                  initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-40px' }}
                  transition={{ duration: 0.5 }}
                  className={`rounded-2xl overflow-hidden border ${isHero ? 'border-accent/50 shadow-lg shadow-accent/20' : 'border-border/60'} bg-card/40`}
                >
                  <div className={`relative h-44 ${isHero ? 'ring-2 ring-accent' : ''}`}>
                    <img src={stopImage(s)} alt={s.name} className="w-full h-full object-cover" loading="lazy" />
                    <div className="absolute inset-0 bg-gradient-to-t from-card via-card/30 to-transparent" />
                    <div className="absolute top-3 left-3 flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-full bg-background/70 backdrop-blur-sm text-[10px] font-bold text-accent">
                        Ch.{i + 1} · {s.chapterTitle}
                      </span>
                      {isHero && <span className="px-2 py-0.5 rounded-full bg-gradient-accent text-accent-foreground text-[9px] font-bold uppercase tracking-wider">★ Signature</span>}
                    </div>
                  </div>
                  <div className="p-4 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <h2 className="text-base font-display font-bold">{s.name}</h2>
                      <span className="text-xs text-muted-foreground flex items-center gap-1"><Clock className="w-3 h-3" />{s.time}</span>
                    </div>
                    <p className="text-sm text-muted-foreground leading-relaxed">{s.description}</p>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground pt-0.5">
                      <span className="flex items-center gap-1"><Star className="w-3 h-3 fill-accent text-accent" />{s.rating}</span>
                      <span>· {s.category}</span>
                    </div>
                    {isHero && (
                      <div className="mt-2 px-3 py-2.5 rounded-xl border border-accent/35 bg-gradient-to-r from-accent/15 to-accent/5">
                        <p className="text-[9px] uppercase tracking-[0.2em] font-bold text-accent">The Moment</p>
                        <p className="mt-1 text-sm italic leading-snug text-foreground/90" style={{ fontFamily: 'Georgia, serif' }}>“{DEMO.momentOfDay}”</p>
                      </div>
                    )}
                  </div>
                </motion.article>
                {s.narrativeBridge && (
                  <p className="px-6 py-3 text-[13px] italic text-muted-foreground/80 text-center leading-snug" style={{ fontFamily: 'Georgia, serif' }}>
                    {s.narrativeBridge}
                  </p>
                )}
              </div>
            );
          })}
        </section>

        {/* Closing */}
        <section className="py-8 text-center">
          <p className="text-base italic text-muted-foreground leading-relaxed" style={{ fontFamily: 'Georgia, serif' }}>
            {DEMO.closingLine}
          </p>
        </section>

        {/* Conversion block */}
        <section className="rounded-3xl border border-accent/30 bg-gradient-to-b from-accent/10 to-transparent p-6 text-center">
          <h3 className="text-xl font-display font-bold">Now make one that's yours.</h3>
          <p className="mt-2 text-sm text-muted-foreground max-w-xs mx-auto">
            Tell Routte your city, your vibe, your pace — ORIONS VÆST writes a day-story built around you, in about 30 seconds.
          </p>
          <button onClick={() => goSignup('body')} className="mt-5 w-full h-14 rounded-2xl bg-accent text-accent-foreground font-display font-bold text-sm uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg shadow-accent/25">
            Plan my own ROUTTE <ArrowRight className="w-4 h-4" />
          </button>
        </section>
      </main>

      {/* Sticky CTA */}
      <div className="fixed bottom-0 inset-x-0 z-30 px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] bg-gradient-to-t from-background via-background/95 to-transparent">
        <button onClick={() => goSignup('sticky')} className="mx-auto max-w-xl w-full h-14 rounded-2xl bg-accent text-accent-foreground font-display font-bold text-sm uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg shadow-accent/25">
          Sign up to plan yours <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

export default Demo;
