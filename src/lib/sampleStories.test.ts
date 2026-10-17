import { describe, it, expect, beforeEach } from 'vitest';
import { cachedSampleStory, cleanSample, poiIdOf, primeSampleStories, rowHasRealStory, _clearSampleCache } from './sampleStories';

const ID = '0b6f2c1e-1111-4222-8333-444455556666';
const stored = {
  story: 'Regulars come early for a quiet cup.', host_role: 'the person at the counter', best_moment: 'Early morning.', order_this: '', insider_tip: 'Sit by the window.',
  lang: {
    en: { story: 'Regulars come early for a quiet cup.', host_role: 'the person at the counter', best_moment: 'Early morning.', order_this: '', insider_tip: 'Sit by the window.' },
    th: { story: 'คนแถวนี้มานั่งจิบกาแฟเงียบๆ ตอนเช้า', host_role: 'คนชงกาแฟ', best_moment: 'ช่วงเช้า', order_this: '', insider_tip: 'นั่งริมหน้าต่าง' },
  },
  written_at: '2026-10-17T00:00:00Z', model: 'claude-sonnet-5-5', v: 1,
};

describe('sample stories', () => {
  beforeEach(() => _clearSampleCache());

  it('picks the language, drops empty fields', () => {
    expect(cleanSample(stored, 'th')?.story).toContain('กาแฟ');
    const en = cleanSample(stored, 'en');
    expect(en?.story).toBe('Regulars come early for a quiet cup.');
    expect(en?.orderThis).toBeUndefined();
    expect(cleanSample({ story: '' }, 'en')).toBeNull();
    expect(cleanSample({ story: 'English only' }, 'th')).toBeNull();
  });

  it('never yields a sample for a place with a real story', () => {
    primeSampleStories([{ id: ID, story: 'What the owner told us.', source_data: { sample_story: stored } }]);
    expect(cachedSampleStory(ID, 'en')).toBeNull();
    primeSampleStories([{ id: ID, insider_tip: ' ', source_data: { sample_story: stored } }]);
    expect(cachedSampleStory(ID, 'en')?.story).toBe(stored.story);
    expect(rowHasRealStory({ best_moment: 'Dusk' })).toBe(true);
  });

  it('maps route stops and Explore items to poi ids', () => {
    expect(poiIdOf({ id: 'stop_1', placeId: `db:${ID}` })).toBe(ID);
    expect(poiIdOf({ id: ID })).toBe(ID);
    expect(poiIdOf({ id: 'gp:abc', placeId: 'ChIJxyz' })).toBeNull();
  });
});
