'use client';
import SeoLandingShell from '@/components/seo/SeoLandingShell';
import { PLANS_LINE, WHERE_LINE } from '@/components/seo/copy';

const PersonalizedItinerary = () => (
  <SeoLandingShell
    path="/personalized-travel-itinerary"
    title="A personal itinerary that fits the time you have | Routte"
    description="Tell Routte how much time you have and how you feel. It turns local stories — told by the people behind each place — into a route you can actually go and do."
    h1="A day that fits the time you have — told by the people who know it."
    intro={
      <>
        <p>
          Tell Routte how long you have, who you're with and how you feel — or just say it in your own words. Routte
          makes a route from places chosen by hand, in an order that works, and says why each stop is there.
        </p>
        <p>
          Every word about a place comes from the person behind it. Everyone gets the same quality of day — Routte
          doesn't grade days by plan, and no venue can pay for position.
        </p>
      </>
    }
    storiesNote="Chiang Mai, where Routte starts. Illustrations of the shape of a day, not real Routtes."
    stories={[
      {
        title: 'Two free hours after lunch',
        intro: 'Close by, on foot, nothing rushed.',
        stops: ['A roaster on a side street · 13:30', 'A craft workshop · 14:30', 'A quiet temple · 15:15'],
      },
      {
        title: 'An evening with friends',
        intro: 'Food first, then somewhere to talk.',
        stops: ['A family noodle shop · 18:00', 'A night market · 19:30', 'A small bar with live music · 21:00'],
      },
    ]}
    faqs={[
      { q: 'How much does Routte cost?', a: PLANS_LINE },
      { q: 'How is this different from asking a chatbot?', a: 'Routte only uses places chosen by hand, and every description comes from a local — if there is no local story, it says nothing rather than making one up.' },
      { q: 'Where does it work?', a: WHERE_LINE },
    ]}
  />
);

export default PersonalizedItinerary;
