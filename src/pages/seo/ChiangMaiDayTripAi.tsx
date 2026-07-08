import SeoLandingShell from '@/components/seo/SeoLandingShell';

const ChiangMaiDayTripAi = () => (
  <SeoLandingShell
    path="/chiang-mai-day-trip-ai"
    title="Chiang Mai Day Trip by AI — Personalized Itineraries | ROUTTE"
    description="Plan a Chiang Mai day trip with AI. ROUTTE writes a story-shaped day around your lifestyle — temples, cafés, night markets, hidden gems. Free."
    h1="A Chiang Mai day trip, told as a story."
    intro={
      <>
        <p>
          Chiang Mai's magic is in the pacing. ROUTTE matches its rhythm to yours — slow mornings in the Old City, café
          breaks when you need them, and a sunset spot that actually delivers.
        </p>
        <p>
          ORIONS VÆST mixes the temples you came for with the corners locals love, then ties them together with bridges
          that read like a friend texting you the plan.
        </p>
      </>
    }
    stories={[
      {
        title: 'Old City temple loop',
        intro: 'Three temples, two coffees, one perfect khao soi.',
        stops: ['Coffee in a wooden house · 8:30', 'Wat Phra Singh · 10:00', 'Wat Chedi Luang · 11:00', 'Khao soi lunch · 12:30', 'Wat Suan Dok sunset · 18:00'],
      },
      {
        title: 'Nimman café crawl',
        intro: 'For the slow foodie who treats coffee as research.',
        stops: ['Roaster #1 · 9:30', 'Bookstore stop · 11:00', 'Lunch at a hidden noodle shop · 12:30', 'Roaster #2 · 15:00', 'Sunset bar · 18:30'],
      },
      {
        title: 'Doi Suthep + night market',
        intro: 'A classic Chiang Mai day, well-sequenced.',
        stops: ['Brunch · 10:00', 'Doi Suthep · 13:00', 'Bhubing Palace gardens · 15:00', 'Sunday Walking Street · 19:00'],
      },
    ]}
    faqs={[
      { q: 'How many stops fit in a day?', a: 'ROUTTE recommends 4–6 stops based on your pace setting — chill, balanced, or packed.' },
      { q: 'Can it handle Doi Suthep transport?', a: 'Yes — pick "car" or "motorbike" as your transport and AI factors in drive times.' },
      { q: 'Does it work for solo travelers?', a: 'Yes — set "solo" as your social mode and we lean toward calmer, walkable picks.' },
    ]}
  />
);

export default ChiangMaiDayTripAi;
