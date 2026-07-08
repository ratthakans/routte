import SeoLandingShell from '@/components/seo/SeoLandingShell';

const LampangThingsToDo = () => (
  <SeoLandingShell
    path="/lampang-things-to-do"
    title="Lampang Things To Do — AI-Made Day Trips | ROUTTE"
    description="The best things to do in Lampang, sequenced as a one-day story by AI. Temples, ceramics, horse carts, riverside cafés — designed around your lifestyle. Free."
    h1="Things to do in Lampang — as one beautifully-paced day."
    intro={
      <>
        <p>
          Lampang is Thailand's quiet cinematic city — horse carts, riverside cafés, the most photogenic temple in the
          North. ROUTTE's ORIONS VÆST sequences it all into a single calm day that feels like a movie.
        </p>
        <p>
          We blend the icons (Wat Phra That Lampang Luang) with the under-the-radar finds (ceramic studios, wooden
          coffee houses, the Wang River sunset spot) and write the bridges between them.
        </p>
      </>
    }
    stories={[
      {
        title: 'Old town slow morning',
        intro: 'Coffee, temple, riverside lunch — Lampang at its calmest.',
        stops: ['Wooden-house coffee · 8:30', 'Kad Kong Ta walk · 10:00', 'Wat Phra Kaew Don Tao · 11:30', 'Wang River lunch · 13:00'],
      },
      {
        title: 'Ceramics and craft day',
        intro: 'The studios, the chicken bowl factory, the dragon kilns.',
        stops: ['Dhanabadee Ceramic Museum · 10:00', 'Studio workshop · 13:00', 'Old-town café · 16:00', 'Night market · 19:00'],
      },
      {
        title: 'Temple icon + sunset',
        intro: 'The classic Lampang arc — out to Ko Kha, back for golden hour.',
        stops: ['Wat Phra That Lampang Luang · 10:30', 'Local lunch · 13:00', 'Horse-cart ride · 15:30', 'Wang River sunset · 18:00'],
      },
    ]}
    faqs={[
      { q: 'How many days do I need for Lampang?', a: 'One day covers the highlights. Two days lets you slow down and explore ceramics + craft studios.' },
      { q: 'Is Lampang worth visiting?', a: 'Yes — it has Northern Thailand\'s most photogenic temple and a calm, lived-in old town with very few tourists.' },
      { q: 'How do I get there?', a: 'Lampang is 90 minutes by car from Chiang Mai, or reachable by train and bus.' },
    ]}
  />
);

export default LampangThingsToDo;
