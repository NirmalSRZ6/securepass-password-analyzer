// Disjoint printable ASCII groups. The special group includes all 32 punctuation marks.
const groups = {
  upper: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
  lower: "abcdefghijklmnopqrstuvwxyz",
  numbers: "0123456789",
  special: "!\"#$%&'()*+,-./:;<=>?@[\\]^_`{|}~",
};
const ambiguous = "0Oo1IiLl|";

export function generatePassword(options) {
  const { length, excludeAmbiguous = false } = options ?? {};
  if (!Number.isInteger(length) || length < 8 || length > 128) {
    throw new RangeError("Choose a length from 8 to 128.");
  }
  const selected = [];
  for (const [key, characters] of Object.entries(groups)) {
    const enabled = options[key];
    if (enabled !== undefined && typeof enabled !== "boolean") {
      throw new TypeError("Invalid character selection.");
    }
    if (enabled) selected.push(characters);
  }
  if (!selected.length) throw new RangeError("Select at least one character group.");
  if (typeof excludeAmbiguous !== "boolean") throw new TypeError("Invalid ambiguity setting.");

  const pool = [...selected.join("")].filter(char => !excludeAmbiguous || !ambiguous.includes(char));
  // Every index has exactly the same number of accepted byte values.
  const limit = 256 - (256 % pool.length);
  const bytes = new Uint8Array(length * 2);
  const candidate = new Array(length);
  let used = 0;
  try {
    // Bound retries so even a broken random source cannot freeze the page.
    for (let batch = 0; batch < 256; batch++) {
      globalThis.crypto.getRandomValues(bytes);
      for (const byte of bytes) {
        if (byte >= limit) continue;
        candidate[used++] = pool[byte % pool.length];
        if (used !== length) continue;

        // Condition uniform whole strings on the requirements. Forcing one
        // position per group would overrepresent some valid combinations.
        if (selected.every(group => candidate.some(char => group.includes(char)))) {
          return candidate.join("");
        }
        used = 0;
      }
    }
    throw new Error("Unable to generate a valid password.");
  } finally {
    bytes.fill(0);
    candidate.fill("");
  }
}
