// Systematic Vandermonde Reed-Solomon codec over GF(2^8) (poly 0x11d).
// Byte-for-byte compatible with github.com/klauspost/reedsolomon v1.15.0
// (default Vandermonde matrix: V[r][c] = galExp(r, c), G = V * V_top^-1).

import { galExp, galInv, galMul } from "./gf256.js";

const MATRIX_CACHE = new Map();
const TEXT_ENCODER = new TextEncoder();

export function identityMatrix(size) {
  const m = Array.from({ length: size }, () => new Uint8Array(size));
  for (let i = 0; i < size; i += 1) {
    m[i][i] = 1;
  }
  return m;
}

export function vandermonde(rows, cols) {
  const m = Array.from({ length: rows }, () => new Uint8Array(cols));
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      m[r][c] = galExp(r, c);
    }
  }
  return m;
}

export function multiplyMatrices(left, right) {
  const rows = left.length;
  const inner = left[0].length;
  const cols = right[0].length;
  if (inner !== right.length) {
    throw new RangeError(
      `Matrix dimension mismatch: left cols (${inner}) != right rows (${right.length})`
    );
  }
  const out = Array.from({ length: rows }, () => new Uint8Array(cols));
  for (let r = 0; r < rows; r += 1) {
    const lRow = left[r];
    const oRow = out[r];
    for (let c = 0; c < cols; c += 1) {
      let acc = 0;
      for (let i = 0; i < inner; i += 1) {
        acc ^= galMul(lRow[i], right[i][c]);
      }
      oRow[c] = acc;
    }
  }
  return out;
}

export function invertMatrix(matrix) {
  const size = matrix.length;
  if (size === 0 || matrix.some((row) => row.length !== size)) {
    throw new RangeError("Only non-empty square matrices can be inverted");
  }

  // Augment [M | I] and run Gauss-Jordan elimination over GF(2^8).
  const work = Array.from({ length: size }, (_, r) => {
    const row = new Uint8Array(size * 2);
    row.set(matrix[r], 0);
    row[size + r] = 1;
    return row;
  });

  for (let r = 0; r < size; r += 1) {
    if (work[r][r] === 0) {
      for (let below = r + 1; below < size; below += 1) {
        if (work[below][r] !== 0) {
          const tmp = work[r];
          work[r] = work[below];
          work[below] = tmp;
          break;
        }
      }
    }
    if (work[r][r] === 0) {
      throw new Error("Matrix is singular and cannot be inverted");
    }
    if (work[r][r] !== 1) {
      const scale = galInv(work[r][r]);
      for (let c = 0; c < size * 2; c += 1) {
        work[r][c] = galMul(work[r][c], scale);
      }
    }
    for (let below = r + 1; below < size; below += 1) {
      const scale = work[below][r];
      if (scale === 0) continue;
      for (let c = 0; c < size * 2; c += 1) {
        work[below][c] ^= galMul(scale, work[r][c]);
      }
    }
  }

  for (let d = 0; d < size; d += 1) {
    for (let above = 0; above < d; above += 1) {
      const scale = work[above][d];
      if (scale === 0) continue;
      for (let c = 0; c < size * 2; c += 1) {
        work[above][c] ^= galMul(scale, work[d][c]);
      }
    }
  }

  return work.map((row) => row.slice(size, size * 2));
}

function validateParams(k, m) {
  if (!Number.isInteger(k) || k < 1) {
    throw new RangeError(`k (data shards) must be an integer >= 1, got ${k}`);
  }
  if (!Number.isInteger(m) || m < 1) {
    throw new RangeError(`m (parity shards) must be an integer >= 1, got ${m}`);
  }
  if (k + m > 256) {
    throw new RangeError(`k + m must be <= 256 in GF(2^8), got ${k + m}`);
  }
}

export function buildGeneratorMatrix(k, m) {
  validateParams(k, m);
  const key = `${k}:${m}`;
  if (MATRIX_CACHE.has(key)) {
    return MATRIX_CACHE.get(key);
  }
  const n = k + m;
  const vm = vandermonde(n, k);
  const top = vm.slice(0, k);
  const topInv = invertMatrix(top);
  const gen = multiplyMatrices(vm, topInv);
  MATRIX_CACHE.set(key, gen);
  return gen;
}

export function encode(inputBytes, k, m) {
  validateParams(k, m);
  const data =
    typeof inputBytes === "string"
      ? TEXT_ENCODER.encode(inputBytes)
      : inputBytes instanceof Uint8Array
        ? inputBytes
        : Uint8Array.from(inputBytes);

  const n = k + m;
  const originalLen = data.length;
  const shardSize = originalLen > 0 ? Math.ceil(originalLen / k) : 1;
  const paddingBytes = shardSize * k - originalLen;
  const matrix = buildGeneratorMatrix(k, m);

  const shards = Array.from({ length: n }, () => new Uint8Array(shardSize));

  for (let i = 0; i < k; i += 1) {
    const start = i * shardSize;
    if (start >= originalLen) break;
    const end = Math.min(originalLen, start + shardSize);
    shards[i].set(data.subarray(start, end), 0);
  }

  for (let r = k; r < n; r += 1) {
    const coeffs = matrix[r];
    const parity = shards[r];
    for (let c = 0; c < k; c += 1) {
      const coeff = coeffs[c];
      if (coeff === 0) continue;
      const src = shards[c];
      for (let idx = 0; idx < shardSize; idx += 1) {
        parity[idx] ^= galMul(coeff, src[idx]);
      }
    }
  }

  return { k, m, n, originalLen, shardSize, paddingBytes, matrix, shards };
}

export function reconstruct(shardsOrNull, k, m, originalLen) {
  validateParams(k, m);
  const n = k + m;
  if (!Array.isArray(shardsOrNull) || shardsOrNull.length !== n) {
    throw new RangeError(`Expected ${n} shard slots (got ${shardsOrNull?.length})`);
  }
  if (!Number.isInteger(originalLen) || originalLen < 0) {
    throw new RangeError(`originalLen must be an integer >= 0, got ${originalLen}`);
  }

  const survivingIndices = [];
  const survivingShards = [];
  let shardSize = -1;

  for (let i = 0; i < n; i += 1) {
    const blk = shardsOrNull[i];
    if (blk === null || blk === undefined) continue;
    const view = blk instanceof Uint8Array ? blk : Uint8Array.from(blk);
    if (view.length === 0) {
      throw new Error(`Shard ${i} is empty`);
    }
    if (shardSize === -1) {
      shardSize = view.length;
    } else if (view.length !== shardSize) {
      throw new Error(
        `Mismatched shard size at index ${i}: got ${view.length}, want ${shardSize}`
      );
    }
    if (survivingIndices.length < k) {
      survivingIndices.push(i);
      survivingShards.push(view);
    }
  }

  if (survivingIndices.length < k) {
    throw new Error(
      `Insufficient shards to reconstruct: got ${survivingIndices.length}, need at least ${k}`
    );
  }
  if (originalLen > shardSize * k) {
    throw new RangeError(
      `originalLen (${originalLen}) exceeds capacity (${shardSize * k})`
    );
  }

  const generatorMatrix = buildGeneratorMatrix(k, m);
  const subMatrix = survivingIndices.map((idx) => generatorMatrix[idx].slice());
  const invSubMatrix = invertMatrix(subMatrix);

  const recoveredDataShards = Array.from(
    { length: k },
    () => new Uint8Array(shardSize)
  );

  for (let r = 0; r < k; r += 1) {
    const row = invSubMatrix[r];
    const target = recoveredDataShards[r];
    for (let c = 0; c < k; c += 1) {
      const coeff = row[c];
      if (coeff === 0) continue;
      const src = survivingShards[c];
      for (let idx = 0; idx < shardSize; idx += 1) {
        target[idx] ^= galMul(coeff, src[idx]);
      }
    }
  }

  const rebuiltShards = Array.from({ length: n }, () => new Uint8Array(shardSize));
  for (let i = 0; i < k; i += 1) {
    rebuiltShards[i].set(recoveredDataShards[i]);
  }
  for (let r = k; r < n; r += 1) {
    const coeffs = generatorMatrix[r];
    const parity = rebuiltShards[r];
    for (let c = 0; c < k; c += 1) {
      const coeff = coeffs[c];
      if (coeff === 0) continue;
      const src = recoveredDataShards[c];
      for (let idx = 0; idx < shardSize; idx += 1) {
        parity[idx] ^= galMul(coeff, src[idx]);
      }
    }
  }

  const combined = new Uint8Array(shardSize * k);
  for (let i = 0; i < k; i += 1) {
    combined.set(recoveredDataShards[i], i * shardSize);
  }

  return {
    data: combined.slice(0, originalLen),
    recoveredDataShards,
    rebuiltShards,
    survivingIndices,
    subMatrix,
    invSubMatrix,
    generatorMatrix,
  };
}
