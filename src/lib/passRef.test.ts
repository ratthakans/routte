import { beforeEach, describe, expect, it } from 'vitest';
import { captureRef, REF_WINDOW_DAYS } from './passRef';

const DAY = 864e5;
const visit = (search: string) => window.history.replaceState(null, '', `/en/${search}`);

describe('partner ref: first touch within 30 days', () => {
  beforeEach(() => { localStorage.clear(); visit(''); });

  it('keeps the first code; a later link inside the window does not replace it', () => {
    visit('?ref=hotel-a');
    expect(captureRef(0)).toBe('hotel-a');
    visit('?ref=creator-b');
    expect(captureRef(29 * DAY)).toBe('hotel-a');
  });
  it('lapses after the window, then a new code counts', () => {
    visit('?ref=hotel-a');
    captureRef(0);
    visit('');
    expect(captureRef((REF_WINDOW_DAYS + 1) * DAY)).toBeNull();
    visit('?ref=creator-b');
    expect(captureRef((REF_WINDOW_DAYS + 1) * DAY)).toBe('creator-b');
  });
  it('keeps a bare code stored by an earlier build', () => {
    localStorage.setItem('routte_pass_ref', 'hotel-a');
    visit('?ref=creator-b');
    expect(captureRef(5 * DAY)).toBe('hotel-a');
  });
  it('ignores codes that are not simple slugs', () => {
    visit('?ref=%3Cscript%3E');
    expect(captureRef(0)).toBeNull();
  });
});
