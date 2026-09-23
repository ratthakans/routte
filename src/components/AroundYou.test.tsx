import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import AroundYou from './AroundYou';
import type { ExplorePOI } from '@/data/exploreData';
import type { LiveByPoi } from '@/hooks/useLiveSignals';

afterEach(cleanup);

const poi = (id: string, extra: Partial<ExplorePOI> = {}): ExplorePOI =>
  ({
    id, name: `Place ${id}`, city: 'Chiang Mai', time: '', category: 'Cafe', mood: 'calm', distance: '',
    rating: 4.2, reviews: 20, description: '', highlights: [], openingHours: '', crowdLevel: 'Moderate',
    imageQuery: 'cafe', exploreCategory: 'food', lat: 18.79, lng: 98.97, ...extra,
  }) as ExplorePOI;

const titles = () => screen.queryAllByRole('heading').map((h) => h.textContent);

describe('AroundYou', () => {
  it('shows nothing rather than empty rails', () => {
    const { container } = render(<AroundYou pois={[poi('a')]} live={new Map()} here={null} city="Chiang Mai" onOpen={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('puts places with a reviewed story in "Only in <city>" and quotes it', () => {
    render(
      <AroundYou
        pois={[poi('a', { story: 'Three generations of the same khao soi.' }), poi('b')]}
        live={new Map()} here={null} city="Chiang Mai" onOpen={vi.fn()}
      />,
    );
    expect(titles()).toEqual(['Only in Chiang Mai']);
    expect(screen.getByText('Three generations of the same khao soi.')).toBeInTheDocument();
    expect(screen.queryByText('Place b')).not.toBeInTheDocument();
  });

  it('surfaces a venue the moment it posts a special, with its note', () => {
    const live: LiveByPoi = new Map([['b', [{ kind: 'special', note: 'Slow-braised beef, today only' }]]]);
    render(<AroundYou pois={[poi('a'), poi('b')]} live={live} here={null} city="Chiang Mai" onOpen={vi.fn()} />);
    expect(titles()).toContain('Happening now');
    expect(screen.getByText('Slow-braised beef, today only')).toBeInTheDocument();
  });

  it('"Quiet right now" needs the venue to say so — a catalog crowd level is not a report', () => {
    render(<AroundYou pois={[poi('a', { crowdLevel: 'Quiet' })]} live={new Map()} here={null} city="Chiang Mai" onOpen={vi.fn()} />);
    expect(titles()).not.toContain('Quiet right now');
    cleanup();
    const live: LiveByPoi = new Map([['a', [{ kind: 'quiet', note: null }]]]);
    render(<AroundYou pois={[poi('a')]} live={live} here={null} city="Chiang Mai" onOpen={vi.fn()} />);
    expect(titles()).toContain('Quiet right now');
  });
});
