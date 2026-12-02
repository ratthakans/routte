import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import PageMeta from '@/components/seo/PageMeta';
import { useTranslation } from 'react-i18next';
import { ArrowRight, MapPin, Clock, BookOpen } from 'lucide-react';
import { track } from '@/lib/analytics';
import { useAuthSession } from '@/hooks/useAuthSession';
import { SampleChip } from '@/components/SampleNotice';

// A sample Routte — what a day looks like, before an account exists.
//
// Every place here is from the fictional sample catalogue (source = 'demo'),
// and the page says so on every card. It replaces a "Golden Hour Lampang" day
// that put invented star ratings and review counts on real Lampang businesses
// and called itself AI-planned — against two rules at once: nothing descriptive
// about a real place unless a local said it, and no stars.

const PHOTO = (file: string) =>
  `https://hykhcatdsydtdhtgwrrb.supabase.co/storage/v1/object/public/poi-photos/demo/${file}`;

type L = { th: string; en: string };
interface SampleStop {
  name: string; time: string; min: number; photo: string; chapter: L; why: L;
  story: L; host: L; order: L;
}

const DAY: { name: L; opening: L; closing: L; stats: L; stops: SampleStop[] } = {
  name: { th: 'บ่ายของการจดจำ', en: 'An afternoon of remembering' },
  opening: {
    th: 'บ่ายหนึ่งในนิมมาน เดินได้ทั้งวัน ทุกที่มีคนเล่าเรื่องของมันให้ฟัง',
    en: 'One afternoon in Nimman, all on foot, and someone at every stop to tell you its story.',
  },
  closing: {
    th: 'เมื่อแสงบ่ายหมด คุณจะจำได้ไม่ใช่แค่ว่าไปที่ไหน แต่จำได้ว่าทำไม',
    en: 'When the light goes, you remember not just where you went, but why.',
  },
  stats: { th: '4 จุด · เดิน 3 กม. · ประมาณ 3 ชั่วโมง', en: '4 stops · 3 km on foot · about 3 hours' },
  stops: [
    {
      name: 'Paper Lantern Roasters', time: '13:00', min: 45, photo: PHOTO('paper-lantern-roasters.jpg'),
      chapter: { th: 'แสงโคมบ่ายเร็ว', en: 'Early lantern light' },
      why: { th: 'บ่ายสองโมงแดดลอดโคมกระดาษที่เจ้าของทำเอง ทั้งห้องค่อย ๆ สว่างขึ้น', en: 'At two, the sun comes through lanterns the owner made himself.' },
      story: { th: 'โรงคั่วเล็ก ๆ หลังบ้านไม้สองชั้น เจ้าของเคยเป็นช่างทำโคมกระดาษ แขวนโคมที่ทำเองไว้ทั่วร้าน', en: 'A small roastery behind a two-storey wooden house, hung with the owner\'s own paper lanterns.' },
      host: { th: 'ต้น · ช่างคั่ว', en: 'Ton · roaster' },
      order: { th: 'เอสเปรสโซโทนิกใส่เปลือกส้มสายน้ำผึ้ง', en: 'Espresso tonic with tangerine peel' },
    },
    {
      name: 'The Tiny Museum of Chairs', time: '13:53', min: 45, photo: PHOTO('the-tiny-museum-of-chairs.jpg'),
      chapter: { th: 'เก้าอี้มีเสียงเล่า', en: 'Chairs with stories' },
      why: { th: 'ทุกตัวมาจากร้านกาแฟที่ปิดไปแล้ว และนั่งได้ทุกตัว', en: 'Every chair came from a café that has closed — and you can sit in all of them.' },
      story: { th: 'นักออกแบบคนหนึ่งสะสมเก้าอี้จากร้านกาแฟที่ปิดตัวไปในเชียงใหม่ ทุกตัวมีป้ายบอกร้านเดิม', en: 'A designer collects chairs from Chiang Mai cafés that have closed; each carries the name of its café.' },
      host: { th: 'นัท · นักออกแบบเฟอร์นิเจอร์', en: 'Nat · furniture designer' },
      order: { th: 'เก้าอี้ไม้จากร้านกาแฟปี 2530', en: 'The 1987 café chair' },
    },
    {
      name: 'Rain Room Café', time: '14:48', min: 50, photo: PHOTO('rain-room-cafe.jpg'),
      chapter: { th: 'เสียงฝนเบาบาง', en: 'Soft rain' },
      why: { th: 'บ่ายที่ฝนตก นี่คือที่ที่ได้ยินเสียงหยดน้ำชัดที่สุด', en: 'On a rainy afternoon, nowhere hears the rain more clearly.' },
      story: { th: 'หลังคากระจกที่ออกแบบให้ได้ยินเสียงฝนชัดที่สุด เจ้าของสร้างร้านนี้เพราะคิดถึงหน้าฝนตอนเด็ก', en: 'A glass roof built to hear the rain, by an owner who missed the rainy seasons of her childhood.' },
      host: { th: 'แพร · สถาปนิก / เจ้าของ', en: 'Prae · architect and owner' },
      order: { th: 'ช็อกโกแลตร้อนใส่พริกไทยดำ', en: 'Hot chocolate with black pepper' },
    },
    {
      name: 'Ink & Indigo', time: '16:02', min: 60, photo: PHOTO('ink-indigo.jpg'),
      chapter: { th: 'สีครามเต็มแสง', en: 'Indigo in the light' },
      why: { th: 'แสงบ่ายส่องผ่านผ้าครามที่แขวนไว้ ทุกผืนมีชื่อช่างย้อมติดอยู่', en: 'Late light through hanging indigo, each cloth signed by the dyer who made it.' },
      story: { th: 'แกลเลอรี่ผ้าย้อมครามจากช่างย้อมห้าหมู่บ้าน พร้อมเรื่องของช่างแต่ละคน', en: 'Indigo from dyers in five villages, with each dyer\'s story beside their cloth.' },
      host: { th: 'มะปราง · ภัณฑารักษ์', en: 'Maprang · curator' },
      order: { th: 'ผ้าพันคอครามป่า', en: 'Wild-indigo scarf' },
    },
  ],
};

const Demo = () => {
  const navigate = useNavigate();
  const { t, i18n } = useTranslation();
  const { session } = useAuthSession();
  const th = i18n.language.startsWith('th');
  const l = (v: L) => (th ? v.th : v.en);
  const go = (where: string) => {
    track('demo_signup_click', { where, signed_in: !!session });
    // Before launch the web has no sign-up: visitors go to the Routte 100 form.
    if (session) navigate('/home');
    else if (Capacitor.isNativePlatform()) navigate('/auth');
    else navigate({ pathname: '/', hash: '#routte-100' });
  };

  return (
    <div className="min-h-dvh bg-background text-foreground pb-32">
      <PageMeta path="/demo" title={t('demoPage.metaTitle')} description={t('demoPage.metaDesc')} />

      <header className="sticky top-0 z-30 flex items-center justify-between px-5 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 bg-background/80 backdrop-blur-xl border-b border-border/50">
        <button onClick={() => navigate(session ? '/home' : '/')} className="font-logo text-lg">ROUTTE</button>
        <SampleChip />
      </header>

      <main className="mx-auto max-w-xl px-5">
        <div className="mt-4 rounded-2xl border border-amber-400/40 bg-amber-400/10 px-3.5 py-3 text-[12px] leading-relaxed text-foreground/90">
          {t('demoPage.notice')}
        </div>

        <motion.section initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} className="pt-6 pb-5">
          <p className="text-[11px] font-bold text-accent mb-2">{t('demoPage.eyebrow')}</p>
          <h1 className="text-3xl font-display font-bold leading-[1.25]">{l(DAY.name)}</h1>
          <p className="mt-3 text-[15px] text-foreground/85 leading-relaxed border-l-2 border-accent/60 pl-3">{l(DAY.opening)}</p>
          <p className="mt-4 flex items-center gap-1.5 text-xs text-muted-foreground"><MapPin className="w-3 h-3" /> {l(DAY.stats)}</p>
        </motion.section>

        <section className="space-y-4">
          {DAY.stops.map((s, i) => (
            <motion.article
              key={s.name}
              initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-40px' }}
              transition={{ duration: 0.45 }}
              className="rounded-2xl overflow-hidden border border-border/60 bg-card/40"
            >
              <div className="relative h-44">
                <img src={s.photo} alt="" className="w-full h-full object-cover" loading="lazy" />
                <div className="absolute inset-0 bg-gradient-to-t from-card via-card/30 to-transparent" />
                <div className="absolute top-3 left-3 flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-full bg-background/75 backdrop-blur-sm text-[11px] font-bold text-accent">
                    {t('demoPage.chapter', { n: i + 1 })} · {l(s.chapter)}
                  </span>
                  <SampleChip />
                </div>
              </div>
              <div className="p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-display font-bold">{s.name}</h2>
                  <span className="text-xs text-muted-foreground flex items-center gap-1 shrink-0"><Clock className="w-3 h-3" />{s.time} · {t('demoPage.mins', { n: s.min })}</span>
                </div>
                <div className="border-l-2 border-accent/60 pl-3">
                  <p className="text-[10px] font-bold text-accent">{t('demoPage.why')}</p>
                  <p className="text-sm text-foreground/90 leading-relaxed">{l(s.why)}</p>
                </div>
                <div className="rounded-xl border border-accent/20 bg-accent/5 p-3">
                  <p className="text-[10px] font-bold text-accent flex items-center gap-1"><BookOpen className="w-3 h-3" /> {t('demoPage.story')}</p>
                  <p className="mt-1 text-[13px] leading-relaxed">{l(s.story)}</p>
                  <p className="mt-1.5 text-[11px] text-muted-foreground">— {l(s.host)}</p>
                  <p className="mt-2 text-[12px]"><span className="text-muted-foreground">{t('demoPage.order')}</span> {l(s.order)}</p>
                </div>
              </div>
            </motion.article>
          ))}
        </section>

        <p className="py-8 text-center text-[15px] text-muted-foreground leading-relaxed">{l(DAY.closing)}</p>

        <section className="rounded-3xl border border-accent/30 bg-gradient-to-b from-accent/10 to-transparent p-6 text-center">
          <h3 className="text-xl font-display font-bold">{t('demoPage.ctaTitle')}</h3>
          <p className="mt-2 text-sm text-muted-foreground max-w-xs mx-auto">{t('demoPage.ctaBody')}</p>
        </section>
      </main>

      <div className="fixed bottom-0 inset-x-0 z-30 px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] bg-gradient-to-t from-background via-background/95 to-transparent">
        <button onClick={() => go('sticky')} className="mx-auto max-w-xl w-full h-14 rounded-2xl bg-accent text-accent-foreground font-display font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-accent/25">
          {session ? t('demoPage.ctaSignedIn') : t('demoPage.ctaSignUp')} <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

export default Demo;
