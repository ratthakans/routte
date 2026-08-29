import { describe, it, expect } from 'vitest';
import { newCoRoutteCode, normaliseCoRoutteCode } from './coRoutteCode';

describe('co-routte codes', () => {
  it('never mints a character that gets misheard', () => {
    // I, L, O and U are the ones people confuse when reading a code aloud.
    for (let i = 0; i < 2000; i++) {
      expect(newCoRoutteCode()).toMatch(/^RTT-[0-9A-HJKMNP-TV-Z]{5}$/);
    }
  });

  it('forgives the confusions it can', () => {
    const code = 'RTT-7K2QF';
    for (const typed of ['rtt-7k2qf', '7K2QF', 'RTT 7K2QF', ' rtt-7k2qf ', 'routte://co/RTT-7K2QF']) {
      expect(normaliseCoRoutteCode(typed)).toBe(code);
    }
    // A spoken "oh" and "eye" land on the digits Crockford maps them to.
    expect(normaliseCoRoutteCode('RTT-O1234')).toBe('RTT-01234');
    expect(normaliseCoRoutteCode('RTT-I2345')).toBe('RTT-12345');
    expect(normaliseCoRoutteCode('RTT-L2345')).toBe('RTT-12345');
  });

  it('refuses what cannot be a code', () => {
    // Joining these used to drop the user into an empty channel that looks
    // identical to a room nobody has arrived in yet.
    for (const bad of ['', '  ', 'RTT-', 'RTT-123', 'RTT-1234567', 'hello there']) {
      expect(normaliseCoRoutteCode(bad)).toBeNull();
    }
  });
});
