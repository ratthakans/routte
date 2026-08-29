// Room codes for Co-Routte.
//
// These are read aloud to the person sitting opposite you, or typed off someone
// else's screen — so the alphabet matters more than the entropy does. Crockford
// base32 drops the four characters that get misheard and mistyped (I, L, O, U)
// and defines how to forgive the confusions anyway: a spoken "oh" is a zero, a
// spoken "eye" or "ell" is a one.
//
// The old codes were four characters of `Math.random().toString(36)`, which is
// a 36-symbol alphabet containing both O and 0, both I and 1, and both S and 5.
// Reading one of those down a table is a coin flip.
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // Crockford base32
const LENGTH = 5; // 32^5 ≈ 33.5M rooms

/** A fresh room code, e.g. `RTT-7K2QF`. */
export function newCoRoutteCode(): string {
  const bytes = new Uint8Array(LENGTH);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < LENGTH; i++) {
    // Modulo over 256 with a 32-symbol alphabet divides evenly, so there is no
    // bias to reject-sample away.
    out += ALPHABET[bytes[i] % ALPHABET.length];
  }
  return `RTT-${out}`;
}

/**
 * Clean up what somebody typed or pasted, and say whether it can be a code.
 *
 * Returns null when it cannot — the sheet used to join whatever string it was
 * given, which dropped a typo into an empty realtime channel that looks exactly
 * like a room where nobody has arrived yet.
 */
export function normaliseCoRoutteCode(raw: string): string | null {
  const cleaned = raw
    .trim()
    .toUpperCase()
    .replace(/^ROUTTE:\/\/CO\//, '')  // pasted straight from a deep link
    .replace(/^RTT-?/, '')
    .replace(/[^0-9A-Z]/g, '')        // spaces, dashes, stray punctuation
    .replace(/[IL]/g, '1')            // Crockford: spoken "eye"/"ell" is a one
    .replace(/O/g, '0')               // spoken "oh" is a zero
    .replace(/U/g, 'V');              // U is excluded; V is what it looks like

  if (cleaned.length !== LENGTH) return null;
  if (![...cleaned].every((c) => ALPHABET.includes(c))) return null;
  return `RTT-${cleaned}`;
}
