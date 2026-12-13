import { commonPasswords, dictionary } from "./words.js";

const levels = ["Very Weak", "Weak", "Moderate", "Strong", "Very Strong"];
const substitutions = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", "$": "s" };
// The bundled entries are literal ASCII words. Prefer longer matches.
const words = new RegExp([...new Set(dictionary)].sort((a, b) => b.length - a.length).join("|"), "g");

function inspectWords(text, chars) {
  const plain = text.replace(/[013457@$]/g, char => substitutions[char]);
  const compact = text.replace(/[^\p{L}\p{N}]/gu, "");
  // Scan from both ends so a long suffix takes linear time.
  let start = 0;
  let end = chars.length;
  const decoration = /[\p{N}\p{P}\p{S}\p{M}\p{Cf}\s]/u;
  while (start < end && decoration.test(chars[start])) start++;
  while (end > start && decoration.test(chars[end - 1])) end--;
  const core = chars.slice(start, end).join("");
  // Decorations and separators can occur together. Fold substitutions
  // before removing separators so that @ and $ keep their letter values.
  const foldedCore = core.replace(/[013457@$]/g, char => substitutions[char]);
  const common = [text, compact, plain, core, foldedCore,
                  core.replace(/[^\p{L}\p{N}]/gu, ""),
                  foldedCore.replace(/[^\p{L}\p{N}]/gu, "")]
    .some(value => commonPasswords.has(value));
  let wordCount = 0;
  let wordLength = 0;
  for (const match of plain.matchAll(words)) {
    wordCount++;
    wordLength += match[0].length;
  }
  return { common, wordCount, wordLength };
}

const sequences = new Set();
const shortSequences = new Set(["123", "321", "abc", "cba", "qwe", "ewq", "asd", "dsa", "!@#", "#@!"]);
for (const row of ["abcdefghijklmnopqrstuvwxyz", "01234567890", "qwertyuiop",
                   "asdfghjkl", "zxcvbnm", "1qaz", "2wsx", "3edc", "!@#$%^&*()"]) {
  for (let i = 0; i <= row.length - 4; i++) {
    const part = row.slice(i, i + 4);
    sequences.add(part);
    sequences.add([...part].reverse().join(""));
  }
}

function inspectPatterns(text, chars) {
  let sequenceLength = 0;
  let lastEnd = 0;
  let run = false;
  let block = false;
  const repeated = new Uint8Array(chars.length);
  for (let i = 2; i < chars.length; i++) {
    if (chars[i] === chars[i - 1] && chars[i] === chars[i - 2]) {
      run = true;
      repeated[i - 1] = repeated[i] = 1;
    }
  }
  // All sequences are ASCII. Count overlapping windows only once.
  for (let i = 2; i < text.length; i++) {
    const four = i >= 3 && sequences.has(text.slice(i - 3, i + 1));
    if (four || shortSequences.has(text.slice(i - 2, i + 1))) {
      sequenceLength += Math.min(four ? 4 : 3, i + 1 - lastEnd);
      lastEnd = i + 1;
    }
  }
  // Consecutive copies of short blocks, including partial-password repeats.
  for (let size = 2; size <= 12; size++) {
    let matching = 0;
    for (let i = size; i < chars.length; i++) {
      matching = chars[i] === chars[i - size] ? matching + 1 : 0;
      if (matching === size) {
        block = true;
        repeated.fill(1, i - size + 1, i + 1);
      } else if (matching > size) {
        repeated[i] = 1;
      }
    }
  }
  // Check whole-string repetition even when the repeated unit is long.
  const periodic = text.length > 1 && (text + text).indexOf(text, 1) < text.length;
  const year = /(?:19|20)[0-9]{2}/.test(text);
  const patterns = [];
  if (run) patterns.push("Character run");
  if (block || periodic) patterns.push("Repeated block");
  if (sequenceLength) patterns.push("Sequence");
  if (year) patterns.push("Year");
  const duplicateLength = repeated.reduce((total, flag) => total + flag, 0);
  return { patterns, periodic, sequenceLength, duplicateLength };
}

function recommendations(result) {
  const tips = [];
  if (result.common) tips.push("This resembles a common password. Replace it entirely.");
  if (result.patterns.includes("Character run") || result.patterns.includes("Repeated block")) {
    tips.push("Replace repeated characters or groups with unrelated text.");
  }
  if (result.patterns.includes("Sequence")) tips.push("Avoid sequences and keyboard paths.");
  if (result.patterns.includes("Year")) tips.push("Leave out predictable years and dates.");
  if (result.wordCount && !result.common) {
    tips.push("Avoid familiar phrases. Choose several unrelated words at random.");
  }
  if (result.length < 16) tips.push("Aim for 16 or more characters, or a longer passphrase.");
  tips.push("Use a unique password for each account. A password manager can help.");
  return tips;
}

function measure(value) {
  const counts = { upper: 0, lower: 0, otherLetters: 0, numbers: 0, special: 0 };
  const seen = new Set();
  let length = 0;
  for (const char of value) {
    length++;
    seen.add(char);
    if (/\p{Lu}|\p{Lt}/u.test(char)) counts.upper++;
    else if (/\p{Ll}/u.test(char)) counts.lower++;
    else if (/\p{L}/u.test(char)) counts.otherLetters++;
    else if (/\p{N}/u.test(char)) counts.numbers++;
    else counts.special++;
  }

  // Reference alphabet sizes are a model, not a measurement of randomness.
  const pool = (counts.upper && 26) + (counts.lower && 26) +
    (counts.otherLetters && 26) + (counts.numbers && 10) + (counts.special && 33);
  const bitsPerCharacter = pool ? Math.log2(pool) : 0;
  const entropy = Math.round(length * bitsPerCharacter * 10) / 10;
  const folded = value.normalize("NFKC").toLowerCase();
  const chars = Array.from(folded);
  const { common, wordCount, wordLength } = inspectWords(folded, chars);
  const { patterns, periodic, sequenceLength, duplicateLength } = inspectPatterns(folded, chars);

  // The score is a separate heuristic. Discount word matches and predictable runs.
  const discount = Math.max(0, wordLength * bitsPerCharacter - wordCount * 9,
    duplicateLength * bitsPerCharacter, sequenceLength * bitsPerCharacter * 0.75);
  let score = Math.min(100, Math.round((entropy - discount) * 0.85)) - 12 * patterns.length;
  if (length < 8) score = Math.min(score, 34);
  else if (length < 12) score = Math.min(score, 59);
  else if (length < 16) score = Math.min(score, 79);
  if (sequenceLength >= length / 2 || (length >= 8 && seen.size <= 3)) score = Math.min(score, 29);
  if (common || periodic || (length && seen.size === 1)) score = Math.min(score, 12);
  score = Math.max(0, Math.min(100, score));

  const result = {
    length, ...counts, repeated: length - seen.size, patterns, common, wordCount,
    entropy, score, level: length ? levels[Math.min(4, Math.floor(score / 20))] : "",
  };
  return { ...result, tips: length ? recommendations(result) : [] };
}

// Return only aggregate measurements and fixed messages, never input fragments.
export function analyze(value) {
  try {
    return measure(value);
  } finally {
    // A successful empty match replaces legacy RegExp.input and capture state
    // in browsers that expose the most recent match to other scripts.
    /^$/.test("");
  }
}
