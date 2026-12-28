// Galois Field GF(2^8) arithmetic using primitive polynomial 0x11d
// (x^8 + x^4 + x^3 + x^2 + 1, generator alpha = 2).
// Matches github.com/klauspost/reedsolomon v1.15.0 (galois.go).

export const PRIM_POLY = 0x11d;
export const FIELD_SIZE = 256;

export const EXP_TABLE = new Uint8Array(512);
export const LOG_TABLE = new Uint8Array(256);

(function initTables() {
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    EXP_TABLE[i] = x;
    EXP_TABLE[i + 255] = x;
    LOG_TABLE[x] = i;
    x <<= 1;
    if (x & 0x100) {
      x ^= PRIM_POLY;
    }
  }
  EXP_TABLE[510] = EXP_TABLE[0];
  EXP_TABLE[511] = EXP_TABLE[1];
  LOG_TABLE[0] = 0;
})();

export function galAdd(a, b) {
  return (a ^ b) & 0xff;
}

export function galSub(a, b) {
  return (a ^ b) & 0xff;
}

export function galMul(a, b) {
  const x = a & 0xff;
  const y = b & 0xff;
  if (x === 0 || y === 0) return 0;
  return EXP_TABLE[LOG_TABLE[x] + LOG_TABLE[y]];
}

export function galDiv(a, b) {
  const x = a & 0xff;
  const y = b & 0xff;
  if (y === 0) {
    throw new RangeError("Division by zero in GF(2^8)");
  }
  if (x === 0) return 0;
  return EXP_TABLE[LOG_TABLE[x] - LOG_TABLE[y] + 255];
}

export function galInv(a) {
  const x = a & 0xff;
  if (x === 0) {
    throw new RangeError("Zero has no multiplicative inverse in GF(2^8)");
  }
  return EXP_TABLE[255 - LOG_TABLE[x]];
}

export function galExp(a, n) {
  const x = a & 0xff;
  if (n === 0) return 1;
  if (x === 0) return 0;
  let logResult = (LOG_TABLE[x] * n) % 255;
  if (logResult < 0) logResult += 255;
  return EXP_TABLE[logResult];
}

/**
 * Performs 8-iteration Russian peasant multiplication in GF(2^8) mod 0x11d
 * and returns both the final product and step-by-step trace records.
 */
export function galMulSteps(a, b) {
  let curA = a & 0xff;
  const factorB = b & 0xff;
  let acc = 0;
  const steps = [];

  for (let bit = 0; bit < 8; bit += 1) {
    const bBit = (factorB >> bit) & 1;
    const accBefore = acc;
    const termA = curA;
    if (bBit === 1) {
      acc = (acc ^ curA) & 0xff;
    }
    const accAfter = acc;
    const overflowed = (curA & 0x80) !== 0;
    const nextA = ((curA << 1) ^ (overflowed ? PRIM_POLY : 0)) & 0xff;

    steps.push({
      bit,
      bBit,
      termA,
      accBefore,
      accAfter,
      nextA,
      overflowed,
    });
    curA = nextA;
  }

  return { result: acc, steps };
}

const SUPERSCRIPTS = {
  2: "²",
  3: "³",
  4: "⁴",
  5: "⁵",
  6: "⁶",
  7: "⁷",
};

export function byteToPoly(byte) {
  const v = byte & 0xff;
  if (v === 0) return "0";
  const terms = [];
  for (let bit = 7; bit >= 0; bit -= 1) {
    if (((v >> bit) & 1) === 0) continue;
    if (bit === 0) terms.push("1");
    else if (bit === 1) terms.push("x");
    else terms.push(`x${SUPERSCRIPTS[bit]}`);
  }
  return terms.join(" + ");
}
