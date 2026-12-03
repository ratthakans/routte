'use client';
import SeoLandingShell from '@/components/seo/SeoLandingShell';
import { PLANS_LINE, WHERE_LINE } from '@/components/seo/copy';

const AiTripPlannerThailand = () => (
  <SeoLandingShell
    path="/ai-trip-planner-thailand"
    title="Routte — a day in Thailand, made from local stories | Routte"
    description="Routte turns local stories — told by the people behind each place — into a route you can actually go and do. Starting in Chiang Mai."
    h1="Don't search the city. Experience it."
    intro={
      <>
        <p>
          Most trip planners hand you a list of pins. Routte starts from what the people behind each place know — why
          the shop is there, what to order, when to go — and turns it into a route that fits the time you have.
        </p>
        <p>
          The words come from locals; Routte puts the day in order. We open one city at a time, with places chosen by
          hand, and only when the city is ready.
        </p>
      </>
    }
    storiesNote="Chiang Mai, where Routte starts. Illustrations of the shape of a day, not real Routtes."
    stories={[
      {
        title: 'Chiang Mai · a slow morning',
        intro: 'Coffee, a quiet temple and a long lunch.',
        stops: ['Coffee in a wooden house · 8:30', 'A backstreet temple · 10:00', 'Khao soi lunch · 12:30'],
      },
      {
        title: 'Chiang Mai · an afternoon of craft',
        intro: 'Workshops, a roaster, a sunset.',
        stops: ['A potter at the wheel · 13:30', 'A roaster on a side street · 16:00', 'A viewpoint for sunset · 18:00'],
      },
    ]}
    faqs={[
      { q: 'Which cities does Routte cover?', a: WHERE_LINE },
      { q: 'How are places chosen?', a: 'By hand, each with a story from the person behind it. Venues can\'t pay for position; among equally good fits, places Routte sent fewer people to this week come first.' },
      { q: 'Is it free?', a: PLANS_LINE },
    ]}
  />
);

export default AiTripPlannerThailand;
