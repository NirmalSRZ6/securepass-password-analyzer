// Synthetic fixtures only. The analyzer runs unchanged in the browser.
import assert from "node:assert/strict";
import test from "node:test";
import { analyze } from "../securepass/static/js/analysis.js";
import { commonPasswords } from "../securepass/static/js/words.js";

test("empty input resets every measurement", () => {
  const result = analyze("");
  for (const key of ["length", "upper", "lower", "numbers", "special", "otherLetters",
                     "repeated", "entropy", "score", "wordCount"]) {
    assert.equal(result[key], 0);
  }
  assert.equal(result.level, "");
  assert.equal(result.common, false);
  assert.deepEqual(result.patterns, []);
  assert.deepEqual(result.tips, []);
});

test("all five bands have consistent labels and scores", () => {
  const examples = [
    ["Password123!", "Very Weak", 0, 19],
    ["kzN5H", "Weak", 20, 39],
    ["R7q!d3Vb", "Moderate", 40, 59],
    ["L9!g75Dpx8-r", "Strong", 60, 79],
    ["cF4%0hZ@98Dtmk!a", "Very Strong", 80, 100],
  ];
  for (const [sample, level, min, max] of examples) {
    const result = analyze(sample);
    assert.equal(result.level, level);
    assert.ok(Number.isInteger(result.score) && result.score >= min && result.score <= max);
  }
});

test("entropy assumes a pool and stays separate from pattern penalties", () => {
  const repeated = analyze("Aa1!Aa1!Aa1!");
  const varied = analyze("L9!g75Dpx8-r");
  assert.equal(repeated.entropy, 78.8);
  assert.equal(repeated.entropy, varied.entropy);
  assert.ok(repeated.score < varied.score);
});

test("the local examples and common variations receive low scores", () => {
  for (const sample of [...commonPasswords, "P@ssw0rd2026!", "ＰＡＳＳＷＯＲＤ", "LetMeIn!!",
                         "🔐P@ssw0rd2026!🔐", "🌈password2026", "🔐password🔐🔐"]) {
    const result = analyze(sample);
    assert.ok(result.common);
    assert.equal(result.level, "Very Weak");
  }
});

test("combined separators, substitutions and decorations cannot hide a common word", () => {
  for (const sample of ["p-a-s-s-w-o-r-d2026!", "🔐P@ss-w0rd2026!", "W.e.l.c.o.m.e99"]) {
    const result = analyze(sample);
    assert.equal(result.common, true);
    assert.ok(result.score <= 12);
    assert.ok(result.tips.some(tip => tip.includes("Replace it")));
  }
  assert.equal(analyze("R7-qp!d3-Vb2026").common, false);
});

test("score endpoints and entropy edge cases remain finite", () => {
  assert.equal(analyze("AAAAAA").score, 0);
  assert.equal(analyze("cF4%0hZ@98Dtmk!aYw2^").score, 100);
  assert.equal(analyze("00000000").entropy, 26.6);
  const example = analyze("🔐abcd🌍");
  assert.ok(example.patterns.includes("Sequence"));
  assert.equal(example.length, 6);
});

test("dictionary words and substitutions are counted without returning them", () => {
  const result = analyze("R1ver-Garden");
  assert.equal(result.wordCount, 2);
  assert.ok(!/r1ver|river|garden/i.test(JSON.stringify(result)));
  assert.ok(result.tips.some(tip => tip.includes("unrelated words")));
});

test("legacy regular expression state does not retain the sample", () => {
  analyze("synthetic2026!");
  if ("input" in RegExp) assert.equal(RegExp.input.length, 0);
  if ("lastMatch" in RegExp) assert.equal(RegExp.lastMatch.length, 0);
});

test("sequences, reverse keyboard rows and years are recognized", () => {
  for (const sample of ["abc", "123", "9876", "Qwerty", "lkjh", "zxcv"]) {
    assert.ok(analyze(sample).patterns.includes("Sequence"));
  }
  assert.ok(analyze("summer2026").patterns.includes("Year"));
});

test("runs and repeated units cannot inflate the score", () => {
  const run = analyze("a".repeat(40) + "b123!");
  assert.ok(run.patterns.includes("Character run"));
  assert.ok(run.score < 20);
  for (const block of ["ba", "A8!s", "qV7!ax8*MkR3Uu"]) {
    const result = analyze(block.repeat(4));
    assert.ok(result.patterns.includes("Repeated block"));
    assert.ok(result.score < 20);
  }
});

test("Unicode code points, spaces and nonconsecutive duplicates are counted", () => {
  const result = analyze("🔐中Éé٢ 🔐");
  assert.deepEqual([result.length, result.upper, result.lower, result.otherLetters,
                    result.numbers, result.special, result.repeated], [7, 1, 1, 1, 1, 3, 1]);
  assert.equal(analyze("   ").length, 3);
  assert.equal(analyze("e\u0301").length, 2);
});

test("long inputs are analyzed in full and scores stay bounded", () => {
  for (const sample of ["Xy8!".repeat(25000), "A" + "!".repeat(100000)]) {
    const result = analyze(sample);
    assert.equal(result.length, sample.length);
    assert.ok(Number.isFinite(result.entropy));
    assert.ok(result.score >= 0 && result.score < 20);
  }
});

test("recommendations respond to changes without retaining a previous sample", () => {
  const weak = analyze("welcome");
  const stronger = analyze("cF4%0hZ@98Dtmk!a");
  assert.ok(weak.tips.some(tip => tip.includes("Replace it")));
  assert.ok(weak.tips.some(tip => tip.includes("16")));
  assert.equal(stronger.common, false);
  assert.ok(stronger.tips.every(tip => !tip.includes("Replace it")));
  assert.ok(stronger.tips.some(tip => tip.includes("unique")));
});
