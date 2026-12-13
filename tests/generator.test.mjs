import assert from "node:assert/strict";
import test from "node:test";
import { generatePassword } from "../securepass/static/js/generator.js";
import { analyze } from "../securepass/static/js/analysis.js";

const names = ["upper", "lower", "numbers", "special"];
const all = { upper: true, lower: true, numbers: true, special: true };

test("all 3,630 valid combinations of groups, exclusions and lengths", () => {
  for (let mask = 1; mask < 16; mask++) {
    const groups = Object.fromEntries(names.map((name, i) => [name, Boolean(mask & (1 << i))]));
    for (const excludeAmbiguous of [false, true]) {
      for (let length = 8; length <= 128; length++) {
        const password = generatePassword({ ...groups, length, excludeAmbiguous });
        assert.equal(password.length, length);
        assert.ok(/^[!-~]+$/.test(password));
        if (excludeAmbiguous) assert.ok(!/[0Oo1IiLl|]/.test(password));
        const result = analyze(password);
        for (const name of names) assert.equal(result[name] > 0, groups[name]);
      }
    }
  }
});

test("empty groups, invalid lengths and invalid option types fail before requesting bytes", t => {
  const rng = t.mock.method(globalThis.crypto, "getRandomValues", () => assert.fail("Unexpected RNG call"));
  for (const length of [-1, 0, 7, 129, 8.5, NaN, Infinity, "20", null]) {
    assert.throws(() => generatePassword({ ...all, length }), RangeError);
  }
  for (const excludeAmbiguous of [false, true]) {
    assert.throws(() => generatePassword({ length: 20, excludeAmbiguous }), RangeError);
  }
  assert.throws(() => generatePassword(null), RangeError);
  assert.throws(() => generatePassword({ length: 20, numbers: "on" }), TypeError);
  assert.throws(() => generatePassword({ ...all, length: 20, excludeAmbiguous: 1 }), TypeError);
  assert.equal(rng.mock.callCount(), 0);
});

test("reject the incomplete byte range before converting to decimal digits", t => {
  const rng = t.mock.method(globalThis.crypto, "getRandomValues", bytes => {
    bytes.set([250, 251, 252, 253, 254, 255, 249, 240, 241, 242, 243, 244, 245, 246]);
  });
  const result = generatePassword({ numbers: true, length: 8 });
  assert.equal(result, "90123456");
  assert.equal(rng.mock.callCount(), 1);
});

test("reject an entire incomplete candidate and preserve the accepted character order", t => {
  t.mock.method(globalThis.crypto, "getRandomValues", bytes => {
    // First eight choose only uppercase. Second eight contain all four groups.
    bytes.set([0, 0, 0, 0, 0, 0, 0, 0, 52, 26, 62, 0, 1, 27, 53, 93]);
  });
  assert.equal(generatePassword({ ...all, length: 8 }), "0a!ABb1~");
});

test("all accepted bytes map evenly, including with exclusions", t => {
  for (const excludeAmbiguous of [false, true]) {
    const pool = excludeAmbiguous ? "23456789" : "0123456789";
    let byte = 0;
    const rng = t.mock.method(globalThis.crypto, "getRandomValues", bytes => {
      bytes.fill(0);
      bytes[0] = byte;
    });
    const counts = new Map([...pool].map(char => [char, 0]));
    const cutoff = 256 - 256 % pool.length;
    for (; byte < cutoff; byte++) {
      const first = generatePassword({ length: 8, numbers: true, excludeAmbiguous })[0];
      counts.set(first, counts.get(first) + 1);
    }
    for (const count of counts.values()) assert.equal(count, cutoff / pool.length);
    rng.mock.restore();
  }
});

test("temporary random bytes are cleared on both success and failure", t => {
  let buffer;
  let fail = false;
  t.mock.method(globalThis.crypto, "getRandomValues", bytes => {
    buffer = bytes.fill(7);
    if (fail) throw new Error("Unavailable");
    return buffer;
  });
  const options = { numbers: true, length: 8 };
  assert.equal(generatePassword(options), "77777777");
  assert.ok(buffer.every(byte => byte === 0));
  fail = true;
  assert.throws(() => generatePassword(options), /Unavailable/);
  assert.ok(buffer.every(byte => byte === 0));
});

test("Web Crypto errors propagate and unusable sources cannot loop forever", t => {
  const broken = t.mock.method(globalThis.crypto, "getRandomValues", () => {
    throw new Error("Random source unavailable");
  });
  assert.throws(() => generatePassword({ ...all, length: 20 }), /Random source unavailable/);
  broken.mock.restore();
  t.mock.method(globalThis.crypto, "getRandomValues", bytes => bytes.fill(255));
  assert.throws(() => generatePassword({ ...all, length: 20 }), /Unable to generate/);
});
