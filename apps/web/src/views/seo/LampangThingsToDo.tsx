'use client';
import SeoLandingShell from '@/components/seo/SeoLandingShell';
import { PLANS_LINE, WHERE_LINE } from '@/components/seo/copy';

const LampangThingsToDo = () => (
  <SeoLandingShell
    path="/lampang-things-to-do"
    title="Things to do in Lampang — a calm day from Chiang Mai | Routte"
    description="Lampang's temples, ceramics and horse carts as one unhurried day — and how Routte, starting in Chiang Mai, thinks about a day like it."
    h1="Things to do in Lampang, as one unhurried day."
    intro={
      <>
        <p>
          Lampang is about 90 minutes from Chiang Mai: horse carts, riverside cafés, ceramic workshops and one of the
          North's most remarkable temples, Wat Phra That Lampang Luang.
        </p>
        <p>
          Routte doesn't make Lampang days yet — it is coming to Phuket Old Town in 2027 first. These are the kinds of days we'd want it to
          make once Lampang's places have been chosen and their stories told.
        </p>
      </>
    }
    storiesNote="Illustrations only — Routte doesn't make Lampang days yet."
    stories={[
      {
        title: 'Old town, slowly',
        intro: 'Coffee, a walk and a riverside lunch.',
        stops: ['Wooden-house coffee · 8:30', 'Kad Kong Ta walk · 10:00', 'Wat Phra Kaew Don Tao · 11:30', 'Wang River lunch · 13:00'],
      },
      {
        title: 'Ceramics and craft',
        intro: 'Lampang\'s rooster bowls, from clay to kiln.',
        stops: ['Dhanabadee Ceramic Museum · 10:00', 'A workshop · 13:00', 'Old-town café · 16:00'],
      },
    ]}
    faqs={[
      { q: 'How many days do I need for Lampang?', a: 'One day covers the highlights; two lets you slow down for the ceramics workshops.' },
      { q: 'Does Routte cover Lampang?', a: 'Not yet. ' + WHERE_LINE },
      { q: 'How much does Routte cost?', a: PLANS_LINE },
    ]}
  />
);

export default LampangThingsToDo;
