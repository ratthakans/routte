import SeoLandingShell from '@/components/seo/SeoLandingShell';

const AiTripPlannerThailand = () => (
  <SeoLandingShell
    path="/ai-trip-planner-thailand"
    title="AI Trip Planner for Thailand — Personalized Day Plans | ROUTTE"
    description="Free AI trip planner for Thailand. ROUTTE designs day-by-day stories across Chiang Mai, Bangkok, Lampang and beyond — tuned to your lifestyle, pace, and taste."
    h1="AI trip planner for Thailand — built by locals, told as a story."
    intro={
      <>
        <p>
          Thailand isn't a checklist country. The temple matters more after the right breakfast. The night market hits
          different after the sunset spot. ROUTTE's ORIONS VÆST knows the order — and writes your day like a story, not
          a spreadsheet.
        </p>
        <p>
          Tell us a city and a vibe. We'll combine verified local POIs with the hidden gems travelers usually miss, and
          pace the day to match your energy. Free, instant, mobile-first.
        </p>
      </>
    }
    stories={[
      {
        title: 'Chiang Mai · the slow temple morning',
        intro: 'Old City wander with coffee, two temples, and a long lunch.',
        stops: ['Specialty coffee · 8:30', 'Wat Phra Singh · 10:00', 'Wat Chedi Luang · 11:00', 'Khao soi lunch · 12:30'],
      },
      {
        title: 'Bangkok · river to rooftop',
        intro: 'A foodie day that crosses the city by boat and ends above it.',
        stops: ['Chinatown dim sum · 11:00', 'Wat Arun · 14:00', 'Chao Phraya ferry · 17:00', 'Rooftop bar · 19:30'],
      },
      {
        title: 'Lampang · horse-cart heritage',
        intro: 'Small-town Thailand at its most cinematic.',
        stops: ['Old market breakfast · 8:00', 'Wat Phra That Lampang Luang · 10:30', 'Ceramic studio · 13:00', 'Wang River sunset · 18:00'],
      },
    ]}
    faqs={[
      { q: 'How accurate are the places?', a: 'POIs are sourced from Google Places and verified by our local team. Hours and addresses are live.' },
      { q: 'Can I do multi-day trips?', a: 'Yes — generate a story per day, save each one to your trip, and follow them with GPS.' },
      { q: 'Is it really free?', a: 'Yes. ROUTTE is free for travelers — we partner with verified local businesses instead of charging users.' },
    ]}
  />
);

export default AiTripPlannerThailand;
