'use client';
import SeoLandingShell from '@/components/seo/SeoLandingShell';
import { PLANS_LINE, WHERE_LINE } from '@/components/seo/copy';

// Routte isn't in Bangkok yet — this page says so rather than promising days
// the app can't make.
const BangkokItineraryAi = () => (
  <SeoLandingShell
    path="/bangkok-itinerary-ai"
    title="Bangkok with Routte — not yet, and why | Routte"
    description="Routte makes days from local stories, one city at a time. Routte is coming to Phuket Old Town in 2027; Bangkok opens when its places are ready."
    h1="Bangkok is coming — when its places are ready."
    intro={
      <>
        <p>
          Routte turns local stories — told by the people behind each place — into a route you can actually go and do.
          That only works once a city's places have been chosen by hand and their stories told, so Routte opens one
          city at a time.
        </p>
        <p>
          We start in Phuket Old Town in 2027. Bangkok comes after that, when it's ready rather than when it's convenient.
        </p>
      </>
    }
    faqs={[
      { q: 'Can Routte plan a Bangkok day today?', a: 'Not yet. ' + WHERE_LINE },
      { q: 'Why not just cover every city?', a: 'Every word Routte says about a place comes from a local. A city without those stories would be another list of pins.' },
      { q: 'How much will it cost?', a: PLANS_LINE },
    ]}
  />
);

export default BangkokItineraryAi;
