import { describe, expect, it } from 'vitest';
import { cleanSinceYear, first300Status, hasLocalStory, isPlacePhotoProxy, storyPayload } from './poiStory';

const proxy = 'https://x.supabase.co/functions/v1/place-photo?name=places%2Fa%2Fphotos%2Fb&w=800';
const own = 'https://x.supabase.co/storage/v1/object/public/poi-photos/abc/1.jpg';

describe('First 300 status', () => {
  it('reads the three states', () => {
    expect(first300Status({ photo_url: proxy })).toBe('not_visited');
    expect(first300Status({ photo_url: proxy, insider_tip: ' sit by the canal ' })).toBe('listened');
    expect(first300Status({ photo_url: own })).toBe('photo_replaced');
  });
  it('whitespace is not a story', () => {
    expect(hasLocalStory({ story: '   ', host_name: '' })).toBe(false);
  });
  it('spots the place-photo proxy', () => {
    expect(isPlacePhotoProxy(proxy)).toBe(true);
    expect(isPlacePhotoProxy(own)).toBe(false);
    expect(isPlacePhotoProxy(null)).toBe(false);
  });
});

describe('storyPayload', () => {
  it('marks a changed story as the curator’s and stamps it', () => {
    const p = storyPayload({ story: ' New words ' }, { story: 'Old', story_source: 'venue' });
    expect(p.story).toBe('New words');
    expect(p.story_source).toBe('curator');
    expect(p.story_updated_at).toBeTypeOf('string');
  });
  it('keeps an untouched story’s source and timestamp', () => {
    const p = storyPayload({ story: 'Same' }, { story: 'Same', story_source: 'venue' });
    expect(p.story_source).toBe('venue');
    expect('story_updated_at' in p).toBe(false);
  });
  it('clips over-long input and drops implausible years', () => {
    const p = storyPayload({ insider_tip: 'x'.repeat(500), since_year: 99999 }, undefined);
    expect((p.insider_tip as string).length).toBe(280);
    expect(p.since_year).toBeNull();
    expect(cleanSinceYear(1967)).toBe(1967);
  });
  it('reads a Buddhist-Era year as CE', () => {
    expect(cleanSinceYear(2510)).toBe(1967);
    expect(cleanSinceYear('2565')).toBe(2022);
    expect(cleanSinceYear(2800)).toBeNull();
  });
  it('leaves out v2 columns when the table lacks them', () => {
    expect('insider_tip' in storyPayload({ insider_tip: 'a' }, undefined, { v2: false })).toBe(false);
  });
});
