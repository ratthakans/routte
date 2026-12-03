'use client';
import SeoLandingShell from '@/components/seo/SeoLandingShell';
import { PLANS_LINE, WHERE_LINE } from '@/components/seo/copy';

const ChiangMaiDayTripAi = () => (
  <SeoLandingShell
    path="/chiang-mai-day-trip-ai"
    title="A Chiang Mai day, from the people who know it | Routte"
    description="Tell Routte how much time you have in Chiang Mai. It turns local stories — told by the people behind each place — into a route you can actually go and do."
    h1="A Chiang Mai day, from the people who know it."
    intro={
      <>
        <p>
          Chiang Mai is one of the cities Routte is working towards; Phuket Old Town comes first, in 2027. The First 300 are places we're listening to, one by one: someone from
          Routte goes and hears each story from the person behind it — the potter, the coffee roaster, the family that
          has run the same noodle shop for decades.
        </p>
        <p>
          Tell Routte how much time you have and how you feel, and it makes a route from those places: where to go, in
          what order, and why each stop is there — in the words of someone who knows it.
        </p>
      </>
    }
    stories={[
      {
        title: 'An Old City morning',
        intro: 'Coffee, two temples and a long lunch, at a walking pace.',
        stops: ['Coffee in a wooden house · 8:30', 'A temple most people walk past · 10:00', 'A craft workshop · 11:15', 'Khao soi lunch · 12:30'],
      },
      {
        title: 'An afternoon of making things',
        intro: 'For people who like to see how things are made.',
        stops: ['A potter at the wheel · 13:30', 'A weaver\'s shop · 15:00', 'A roaster on a side street · 16:15', 'A viewpoint for sunset · 18:00'],
      },
    ]}
    faqs={[
      { q: 'Where does Routte work?', a: WHERE_LINE },
      { q: 'When can I use it?', a: 'Routte is not open to the public yet. It is coming to Phuket Old Town in 2027; Chiang Mai follows when its places are ready.' },
      { q: 'Where do the descriptions come from?', a: 'From the people behind each place. If a place has no story from a local, Routte shows no description rather than inventing one.' },
      { q: 'Can a venue pay to be included?', a: 'No. Money buys venues tools, never people — there are no ads, sponsored spots or boost packages. The full rules are at routte.to/how-routte-chooses.' },
      { q: 'How much does it cost?', a: PLANS_LINE },
    ]}
  />
);

export default ChiangMaiDayTripAi;
