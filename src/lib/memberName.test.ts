import { describe, it, expect } from 'vitest';
import { chosenName } from './memberName';

describe('chosenName', () => {
  it('ignores the email local-part the signup trigger pre-fills', () => {
    expect(chosenName('webtest+9267', 'webtest+9267@routte.to')).toBeNull();
    expect(chosenName('', 'a@b.c')).toBeNull();
    expect(chosenName(null, 'a@b.c')).toBeNull();
  });
  it('returns a name the member actually chose', () => {
    expect(chosenName('  มินตรา ', 'webtest+9267@routte.to')).toBe('มินตรา');
  });
});
