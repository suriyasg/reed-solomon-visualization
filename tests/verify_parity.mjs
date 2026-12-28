// Automated verification for GF(2^8), systematic Vandermonde RS, and pure-JS SHA-256.
// Usage:
//   node tests/verify_parity.mjs
//   node tests/verify_parity.mjs --dump-vectors   (emits JSON vectors for go_parity_check.sh)

import assert from "node:assert/strict";
import crypto from "node:crypto";
import {
  galAdd,
  galDiv,
  galExp,
  galInv,
  galMul,
  galMulSteps,
  galSub,
  PRIM_POLY,
  byteToPoly,
} from "../js/gf256.js";
import { buildGeneratorMatrix, encode, reconstruct } from "../js/rs.js";
import { PIXEL_ICONS } from "../js/payloads.js";
import { sha256Hex } from "../js/sha256.js";

function toHex(u8) {
  return Buffer.from(u8).toString("hex");
}

function buildGoTestVectors() {
  const specs = [
    { name: "DATA (4+2)", k: 4, m: 2, input: Buffer.from("DATA", "utf8") },
    {
      name: "Hello Reed-Solomon (4+2)",
      k: 4,
      m: 2,
      input: Buffer.from("Hello, Reed-Solomon!", "utf8"),
    },
    {
      name: "Odd length 17B (4+2)",
      k: 4,
      m: 2,
      input: Uint8Array.from({ length: 17 }, (_, i) => (i * 37 + 13) & 0xff),
    },
    {
      name: "Single byte (4+1)",
      k: 4,
      m: 1,
      input: Uint8Array.from([0xab]),
    },
    {
      name: "Empty (4+2)",
      k: 4,
      m: 2,
      input: new Uint8Array(0),
    },
    {
      name: "Voyager pixel icon 256B (4+2)",
      k: 4,
      m: 2,
      input: PIXEL_ICONS[0].bytes,
    },
    {
      name: "Vault Shield pixel icon 256B (6+3)",
      k: 6,
      m: 3,
      input: PIXEL_ICONS[1].bytes,
    },
    {
      name: "Launch Rocket pixel icon 256B (2+2)",
      k: 2,
      m: 2,
      input: PIXEL_ICONS[2].bytes,
    },
    {
      name: "VERIFY DATA! (4+2)",
      k: 4,
      m: 2,
      input: Buffer.from("VERIFY DATA!", "utf8"),
    },
  ];

  return specs.map((spec) => {
    const enc = encode(spec.input, spec.k, spec.m);
    return {
      name: spec.name,
      k: spec.k,
      m: spec.m,
      originalLen: enc.originalLen,
      inputHex: toHex(spec.input),
      shardsHex: enc.shards.map(toHex),
    };
  });
}

if (process.argv.includes("--dump-vectors")) {
  console.log(JSON.stringify(buildGoTestVectors()));
  process.exit(0);
}

// 1. GF(2^8) axioms & exact klauspost spot checks
assert.equal(PRIM_POLY, 0x11d);
assert.equal(galExp(0, 0), 1);
assert.equal(galExp(0, 3), 0);
assert.equal(galExp(2, 8), 0x1d);
assert.equal(galInv(1), 1);
assert.equal(galInv(2), 0x8e);
assert.equal(galInv(3), 0xf4);
assert.equal(byteToPoly(0x00), "0");
assert.equal(byteToPoly(0x53), "x⁶ + x⁴ + x + 1");

for (let a = 0; a < 256; a += 1) {
  assert.equal(galAdd(a, a), 0, `a ^ a should be 0 for ${a}`);
  assert.equal(galSub(a, a), 0, `a - a should be 0 for ${a}`);
  if (a !== 0) {
    const inv = galInv(a);
    assert.equal(galMul(a, inv), 1, `a * inv(a) should be 1 for ${a}`);
    assert.equal(galDiv(a, a), 1, `a / a should be 1 for ${a}`);
    assert.equal(galMul(a, 1), a);
    assert.equal(galMul(a, 0), 0);
  }
}

assert.throws(() => galInv(0), RangeError);
assert.throws(() => galDiv(5, 0), RangeError);

const stepPairs = [
  [0, 0],
  [0, 0xff],
  [1, 0xab],
  [0x57, 0x83],
  [0x02, 0x80],
  [0xca, 0x53],
  [0xff, 0xff],
];
for (const [a, b] of stepPairs) {
  const { result, steps } = galMulSteps(a, b);
  assert.equal(steps.length, 8);
  assert.equal(result, galMul(a, b), `galMulSteps mismatch for (${a}, ${b})`);
}
for (let a = 1; a < 256; a += 17) {
  for (let b = 1; b < 256; b += 19) {
    assert.equal(galDiv(galMul(a, b), b), a);
  }
}

// 2. Systematic identity top block check
for (const [k, m] of [
  [4, 2],
  [4, 1],
  [6, 3],
  [2, 2],
  [8, 4],
]) {
  const g = buildGeneratorMatrix(k, m);
  assert.equal(g.length, k + m);
  for (let r = 0; r < k; r += 1) {
    for (let c = 0; c < k; c += 1) {
      assert.equal(g[r][c], r === c ? 1 : 0, `Top block not identity at (${r},${c})`);
    }
  }
}

// 3. Exhaustive drop-any-2 combinations for (4,2) across edge sizes & icons
const rs42Payloads = [
  new Uint8Array(0),
  Uint8Array.from([42]),
  Uint8Array.from([1, 2, 3]),
  Buffer.from("DATA", "utf8"),
  Uint8Array.from([10, 20, 30, 40, 50]),
  Uint8Array.from({ length: 17 }, (_, i) => (i * 53 + 7) & 0xff),
  ...PIXEL_ICONS.map((icon) => icon.bytes),
];

for (const payload of rs42Payloads) {
  const input =
    payload.constructor === Uint8Array ? payload : Uint8Array.from(payload);
  const enc = encode(input, 4, 2);
  let combos = 0;
  for (let d1 = 0; d1 < 6; d1 += 1) {
    for (let d2 = d1 + 1; d2 < 6; d2 += 1) {
      const avail = enc.shards.map((s, idx) =>
        idx === d1 || idx === d2 ? null : s.slice()
      );
      const rec = reconstruct(avail, 4, 2, enc.originalLen);
      assert.deepEqual(rec.data, input, `Failed (4,2) drop (${d1},${d2}) len=${input.length}`);
      for (let i = 0; i < 6; i += 1) {
        assert.deepEqual(rec.rebuiltShards[i], enc.shards[i]);
      }
      combos += 1;
    }
  }
  assert.equal(combos, 15);
}

// Exhaustive drop-any-3 for (6,3) — all C(9,3) = 84 triples
{
  const input = PIXEL_ICONS[0].bytes;
  const enc = encode(input, 6, 3);
  let combos = 0;
  for (let a = 0; a < 9; a += 1) {
    for (let b = a + 1; b < 9; b += 1) {
      for (let c = b + 1; c < 9; c += 1) {
        const avail = enc.shards.map((s, idx) =>
          idx === a || idx === b || idx === c ? null : s.slice()
        );
        const rec = reconstruct(avail, 6, 3, enc.originalLen);
        assert.deepEqual(rec.data, input, `Failed (6,3) drop (${a},${b},${c})`);
        combos += 1;
      }
    }
  }
  assert.equal(combos, 84);

  // Verify < k throws
  const tooFew = enc.shards.map((s, idx) => (idx < 5 ? s : null));
  assert.throws(() => reconstruct(tooFew, 6, 3, enc.originalLen));
}

// 4. Pure-JS SHA-256 vs Node crypto
const hashCases = [
  new Uint8Array(0),
  Buffer.from("abc", "utf8"),
  Buffer.from("a".repeat(55), "utf8"),
  Buffer.from("b".repeat(56), "utf8"),
  Buffer.from("c".repeat(63), "utf8"),
  Buffer.from("d".repeat(64), "utf8"),
  Buffer.from("e".repeat(65), "utf8"),
  Buffer.from("f".repeat(128), "utf8"),
  Buffer.from("Reed-Solomon keeps data alive 🚀", "utf8"),
  PIXEL_ICONS[0].bytes,
];
for (const sample of hashCases) {
  const expected = crypto.createHash("sha256").update(sample).digest("hex");
  const got = sha256Hex(sample);
  assert.equal(got, expected, `SHA-256 mismatch for len=${sample.length}`);
}

console.log(
  `PASS: GF(2^8) axioms, systematic matrix identity, RS (4,2) 15-combo & (6,3) 84-combo recovery, and pure-JS SHA-256 (${hashCases.length} cases).`
);
