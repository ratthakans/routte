import SeoLandingShell from '@/components/seo/SeoLandingShell';

const BangkokItineraryAi = () => (
  <SeoLandingShell
    path="/bangkok-itinerary-ai"
    title="Bangkok Itinerary by AI — Personalized Day Plans | ROUTTE"
    description="Get a Bangkok itinerary written by AI in seconds. Temples, street food, rooftops — sequenced around your pace and taste, free with ROUTTE."
    h1="Your Bangkok day, written by AI in 10 seconds."
    intro={
      <>
        <p>
          Bangkok rewards a planned day. The right ferry, the right hour at Wat Arun, the rooftop with the actual view —
          ROUTTE's ORIONS VÆST puts them in the order that turns a long list into a great day.
        </p>
        <p>
          Pick your vibe (chill, foodie, hidden gems, night owl) and your time window. We do the rest, as a story.
        </p>
      </>
    }
    stories={[
      {
        title: 'Old Bangkok in one elegant arc',
        intro: 'Grand Palace → Wat Pho → ferry → Wat Arun → riverside dinner.',
        stops: ['Grand Palace · 9:00', 'Wat Pho · 11:30', 'Cross-river ferry · 14:00', 'Wat Arun · 14:30', 'Riverside dinner · 18:30'],
      },
      {
        title: 'Street food crawl, locals-only',
        intro: 'Chinatown to Bang Rak, with the stalls that don\'t make the lists.',
        stops: ['Yaowarat warm-up · 18:00', 'Hidden noodle stall · 19:00', 'Skewers alley · 20:00', 'Mango sticky rice · 21:30'],
      },
      {
        title: 'Sunset to skyline',
        intro: 'A slow afternoon that ends 50 floors up.',
        stops: ['Lumpini Park stroll · 17:00', 'Coffee at Sathorn · 18:00', 'Rooftop bar · 19:30', 'Late-night Thai · 22:00'],
      },
    ]}
    faqs={[
      { q: 'How long does it take to plan?', a: 'Under 15 seconds. ORIONS VÆST writes a full story-shaped day with bridges between stops.' },
      { q: 'Will it avoid tourist traps?', a: 'Choose the "hidden gems" lifestyle option in onboarding and ROUTTE prioritizes local picks over crowd magnets.' },
      { q: 'Can I save trips for offline use?', a: 'Yes — saved trips work in low-signal mode and resume on any device.' },
    ]}
  />
);

export default BangkokItineraryAi;
