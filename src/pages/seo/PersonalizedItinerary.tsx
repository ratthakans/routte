import SeoLandingShell from '@/components/seo/SeoLandingShell';

const PersonalizedItinerary = () => (
  <SeoLandingShell
    path="/personalized-travel-itinerary"
    title="Personalized Travel Itinerary — AI Day Plans That Fit Your Lifestyle | ROUTTE"
    description="Generate a personalized travel itinerary in seconds. ROUTTE's ORIONS VÆST tailors every trip to your pace, interests, and the kind of story you want to live."
    h1="Personalized travel itineraries, written for the way you actually travel."
    intro={
      <>
        <p>
          Most trip planners hand you a list of pins. ROUTTE writes you a <strong>story</strong>. Tell us how you like to
          move — chill morning, packed afternoon, night owl wandering — and ORIONS VÆST sequences your day around your
          lifestyle, not someone else's top-10.
        </p>
        <p>
          A personalized itinerary should feel like a friend who knows the city <em>and</em> knows you. We blend hidden
          gems with the icons you actually want to see, pace it for your energy, and stitch the stops together with
          bridges that explain why each one belongs in <em>your</em> day.
        </p>
      </>
    }
    stories={[
      {
        title: 'Slow morning in Old Town, then sunset chasers',
        intro: 'For the chill foodie who likes mornings quiet and evenings golden.',
        stops: ['Local breakfast spot · 8:30', 'Backstreet temple walk · 10:00', 'Riverside lunch · 12:30', 'Hilltop viewpoint · 18:00'],
      },
      {
        title: 'Hidden gems only — no tourist traps',
        intro: 'For the discovery-first traveler who skips the obvious.',
        stops: ['Coffee roaster locals love · 9:00', 'Artisan workshop · 11:00', 'Street-food crawl · 13:00', 'Live music bar · 20:00'],
      },
      {
        title: 'Friends weekend, packed pace',
        intro: 'For groups who want energy from morning to midnight.',
        stops: ['Brunch & photos · 10:00', 'Kayak the river · 12:00', 'Rooftop sunset · 18:30', 'Night market · 21:00'],
      },
    ]}
    faqs={[
      { q: 'Is ROUTTE free?', a: 'Yes. Generating itineraries, saving them, and using GPS during your trip is completely free.' },
      { q: 'How is this different from ChatGPT?', a: "ROUTTE is built for trips — it knows real, verified places, opens on your phone with GPS, and writes a story-shaped day instead of a flat list." },
      { q: 'Can I edit the itinerary?', a: 'Yes — swap any stop, drag to reorder, or ask ORIONS VÆST to regenerate with a different vibe.' },
      { q: 'Does it work outside Thailand?', a: 'Yes for the generator. The deepest local data right now is Thailand — Chiang Mai, Bangkok, Lampang and growing.' },
    ]}
  />
);

export default PersonalizedItinerary;
