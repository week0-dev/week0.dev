// 8-char correlation id generator. Not cryptographic — the id just
// has to be unique within a single tab's lifetime so a reply event
// can be routed back to the awaiting caller. Collision math at 8
// chars of base36 is ~2.8e12 possible values; we never hold enough
// in-flight requests for collision to be a realistic risk.
//
// Kept out of a standalone nanoid dep so @week0/workers has zero
// runtime deps for its protocol surface.

const ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyz";
const ID_LENGTH = 8;

export function nextId(): string {
  let out = "";
  for (let i = 0; i < ID_LENGTH; i++) {
    out += ALPHABET[(Math.random() * ALPHABET.length) | 0];
  }
  return out;
}
