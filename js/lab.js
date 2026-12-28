// 5-Step Mobile-First Interactive Reed-Solomon Lab Controller

import {
  drawByteGridToCanvas,
  drawShardStripToCanvas,
  PIXEL_ICONS,
  TEXT_PRESETS,
} from "./payloads.js";
import { encode, reconstruct } from "./rs.js";
import { sha256Hex, shortHash } from "./sha256.js";

const STEP_META = [
  { label: "Step 1 of 5 · Choose Payload", next: "Configure (k, m) →" },
  { label: "Step 2 of 5 · Configure (k, m)", next: "Encode Live →" },
  { label: "Step 3 of 5 · Live Encode", next: "Enter Chaos Lab →" },
  { label: "Step 4 of 5 · Chaos Lab", next: "Reconstruct & Verify →" },
  { label: "Step 5 of 5 · Reconstruct & Verify", next: "Start Over" },
];

const TEXT_ENCODER = new TextEncoder();
const TEXT_DECODER = new TextDecoder("utf-8", { fatal: false });

const state = {
  step: 1,
  payloadType: "pixel", // "pixel" | "text"
  selectedIconId: PIXEL_ICONS[0].id,
  textValue: TEXT_PRESETS[0],
  k: 4,
  m: 2,
  encoded: null,
  encodeMs: 0,
  manifestHashes: [],
  origHash: "",
  offline: new Set(),
  flipped: new Set(),
  shaVerify: true,
};

function getPayloadBytes() {
  if (state.payloadType === "pixel") {
    const icon =
      PIXEL_ICONS.find((i) => i.id === state.selectedIconId) || PIXEL_ICONS[0];
    return icon.bytes.slice();
  }
  return TEXT_ENCODER.encode(state.textValue);
}

function getPayloadName() {
  if (state.payloadType === "pixel") {
    const icon =
      PIXEL_ICONS.find((i) => i.id === state.selectedIconId) || PIXEL_ICONS[0];
    return icon.name;
  }
  return "Custom Text";
}

function shardLabel(idx) {
  return idx < state.k ? `D${idx}` : `P${idx - state.k}`;
}

function fmtBytesHex(u8, maxBytes = 24) {
  const slice = u8.subarray(0, maxBytes);
  const hex = Array.from(slice)
    .map((b) => b.toString(16).toUpperCase().padStart(2, "0"))
    .join(" ");
  return u8.length > maxBytes ? `${hex} …` : hex;
}

function runEncode() {
  const data = getPayloadBytes();
  const t0 = performance.now();
  state.encoded = encode(data, state.k, state.m);
  state.encodeMs = performance.now() - t0;
  state.origHash = sha256Hex(data);
  state.manifestHashes = state.encoded.shards.map((s) => sha256Hex(s));
  // Clamp offline/flipped sets if k+m shrunk
  for (const idx of Array.from(state.offline)) {
    if (idx >= state.k + state.m) state.offline.delete(idx);
  }
  for (const idx of Array.from(state.flipped)) {
    if (idx >= state.k + state.m) state.flipped.delete(idx);
  }
}

/* -------------------------------------------------------------------------- */
/* Navigation                                                                 */
/* -------------------------------------------------------------------------- */

function setStep(nextStep, { scroll = true, updateHash = true } = {}) {
  const clamped = Math.min(5, Math.max(1, Number(nextStep) || 1));
  state.step = clamped;

  if (clamped >= 3 || !state.encoded) {
    runEncode();
  }

  for (let s = 1; s <= 5; s += 1) {
    const panel = document.getElementById(`step-${s}`);
    if (panel) panel.classList.toggle("is-active", s === clamped);
  }

  const pills = Array.from(document.querySelectorAll(".step-pill[data-go-step]"));
  for (const pill of pills) {
    const s = Number(pill.dataset.goStep);
    pill.classList.toggle("is-active", s === clamped);
    pill.classList.toggle("is-done", s < clamped);
    pill.setAttribute("aria-current", s === clamped ? "step" : "false");
  }

  const label = document.getElementById("lab-step-label");
  if (label) label.textContent = STEP_META[clamped - 1].label;

  const backBtn = document.getElementById("lab-back-btn");
  if (backBtn) backBtn.disabled = clamped === 1;

  const nextBtn = document.getElementById("lab-next-btn");
  if (nextBtn) nextBtn.textContent = STEP_META[clamped - 1].next;

  if (updateHash && location.hash !== `#step-${clamped}`) {
    history.replaceState(null, "", `#step-${clamped}`);
  }

  renderCurrentStep();
  if (scroll) {
    window.scrollTo({ top: 0, behavior: "smooth" });
  } else {
    window.scrollTo(0, 0);
  }
}

/* -------------------------------------------------------------------------- */
/* Step 1: Payload Picker                                                     */
/* -------------------------------------------------------------------------- */

function initStep1() {
  const tabPixel = document.getElementById("tab-pixel");
  const tabText = document.getElementById("tab-text");
  const panelPixel = document.getElementById("panel-pixel");
  const panelText = document.getElementById("panel-text");
  const pickerGrid = document.getElementById("panel-pixel");
  const textInput = document.getElementById("lab-text-input");
  const textPresets = document.getElementById("lab-text-presets");

  // Build icon cards
  for (const icon of PIXEL_ICONS) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "icon-option";
    btn.dataset.iconId = icon.id;
    btn.setAttribute("aria-pressed", String(icon.id === state.selectedIconId));

    const canvas = document.createElement("canvas");
    canvas.className = "pixel-canvas";
    canvas.setAttribute("aria-hidden", "true");
    drawByteGridToCanvas(canvas, icon.bytes, 16, 16);

    const title = document.createElement("strong");
    title.textContent = icon.name;
    const cap = document.createElement("span");
    cap.textContent = icon.caption;

    btn.append(canvas, title, cap);
    btn.addEventListener("click", () => {
      state.selectedIconId = icon.id;
      state.encoded = null;
      renderStep1();
    });
    pickerGrid.append(btn);
  }

  // Build text presets
  textInput.value = state.textValue;
  TEXT_PRESETS.forEach((preset, idx) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "preset-btn";
    b.textContent = `Preset ${idx + 1}`;
    b.addEventListener("click", () => {
      state.textValue = preset;
      textInput.value = preset;
      state.encoded = null;
      renderStep1();
    });
    textPresets.append(b);
  });

  textInput.addEventListener("input", () => {
    state.textValue = textInput.value;
    state.encoded = null;
    renderStep1();
  });

  tabPixel.addEventListener("click", () => {
    state.payloadType = "pixel";
    state.encoded = null;
    panelPixel.classList.remove("hidden");
    panelText.classList.add("hidden");
    renderStep1();
  });

  tabText.addEventListener("click", () => {
    state.payloadType = "text";
    state.encoded = null;
    panelPixel.classList.add("hidden");
    panelText.classList.remove("hidden");
    renderStep1();
  });
}

function renderStep1() {
  document
    .getElementById("tab-pixel")
    .setAttribute("aria-pressed", String(state.payloadType === "pixel"));
  document
    .getElementById("tab-text")
    .setAttribute("aria-pressed", String(state.payloadType === "text"));

  for (const btn of document.querySelectorAll("[data-icon-id]")) {
    btn.setAttribute(
      "aria-pressed",
      String(btn.dataset.iconId === state.selectedIconId)
    );
  }

  const data = getPayloadBytes();
  const hash = sha256Hex(data);
  document.getElementById("lab-payload-summary").textContent =
    `Selected: ${getPayloadName()} · ${data.length} bytes`;
  document.getElementById("lab-payload-hash").textContent =
    `sha256: ${shortHash(hash, 16)}…`;
}

/* -------------------------------------------------------------------------- */
/* Step 2: Configure (k, m)                                                   */
/* -------------------------------------------------------------------------- */

function initStep2() {
  const kSlider = document.getElementById("lab-k");
  const mSlider = document.getElementById("lab-m");

  kSlider.addEventListener("input", () => {
    state.k = Number(kSlider.value) || 4;
    state.encoded = null;
    renderStep2();
  });
  mSlider.addEventListener("input", () => {
    state.m = Number(mSlider.value) || 2;
    state.encoded = null;
    renderStep2();
  });

  for (const btn of document.querySelectorAll("[data-lab-km]")) {
    btn.addEventListener("click", () => {
      const [k, m] = btn.dataset.labKm.split(",").map(Number);
      state.k = k;
      state.m = m;
      kSlider.value = String(k);
      mSlider.value = String(m);
      state.encoded = null;
      renderStep2();
    });
  }
}

function renderStep2() {
  const data = getPayloadBytes();
  const k = state.k;
  const m = state.m;
  const n = k + m;
  const shardSize = data.length > 0 ? Math.ceil(data.length / k) : 1;
  const padding = shardSize * k - data.length;
  const totalEncoded = shardSize * n;
  const repTotal = data.length * (m + 1);
  const overhead = n / k;

  document.getElementById("lab-k").value = String(k);
  document.getElementById("lab-m").value = String(m);
  document.getElementById("lab-k-out").textContent = String(k);
  document.getElementById("lab-m-out").textContent = String(m);
  document.getElementById("lab-m-n").textContent = String(n);
  document.getElementById("lab-m-ovh").textContent = `${overhead.toFixed(2)}×`;
  document.getElementById("lab-m-size").textContent = `${shardSize} B`;
  document.getElementById("lab-m-pad").textContent = `${padding} B`;

  for (const btn of document.querySelectorAll("[data-lab-km]")) {
    btn.setAttribute("aria-pressed", String(btn.dataset.labKm === `${k},${m}`));
  }

  const strip = document.getElementById("lab-km-strip");
  strip.innerHTML = "";
  for (let i = 0; i < n; i += 1) {
    const chip = document.createElement("span");
    chip.className = `km-chip${i >= k ? " is-parity" : ""}`;
    chip.textContent = shardLabel(i);
    strip.append(chip);
  }

  const callout = document.getElementById("lab-km-callout");
  callout.innerHTML = "";
  const left = document.createElement("span");
  left.textContent = `Survives any ${m} offline shard${m === 1 ? "" : "s"} (${totalEncoded} B stored vs. ${repTotal} B for ${m + 1}× replication).`;
  const right = document.createElement("span");
  right.className = "mono tabular";
  const pct = repTotal > 0 ? Math.round(((repTotal - totalEncoded) / repTotal) * 100) : 0;
  right.textContent = pct >= 0 ? `${pct}% smaller` : `${-pct}% larger`;
  callout.append(left, right);
}

/* -------------------------------------------------------------------------- */
/* Step 3: Live Encode                                                        */
/* -------------------------------------------------------------------------- */

function renderStep3() {
  if (!state.encoded) runEncode();
  const enc = state.encoded;
  document.getElementById("lab-encode-meta").textContent =
    `Encoded ${enc.originalLen} B → ${enc.n} shards × ${enc.shardSize} B (${enc.paddingBytes} B zero-pad) in ${state.encodeMs.toFixed(2)} ms`;

  const grid = document.getElementById("lab-encoded-shards");
  grid.innerHTML = "";

  for (let i = 0; i < enc.n; i += 1) {
    const isParity = i >= enc.k;
    const shard = enc.shards[i];
    const card = document.createElement("article");
    card.className = `shard-card${isParity ? " is-parity" : ""}`;

    const top = document.createElement("div");
    top.className = "shard-card-top";
    const name = document.createElement("span");
    name.className = "shard-name";
    name.textContent = shardLabel(i);
    const badge = document.createElement("span");
    badge.className = `badge ${isParity ? "badge-parity" : "badge-data"}`;
    badge.textContent = isParity ? "Parity" : "Data";
    top.append(name, badge);
    card.append(top);

    if (state.payloadType === "pixel") {
      const canvas = document.createElement("canvas");
      canvas.className = "shard-canvas";
      canvas.setAttribute("aria-label", `Pixel band for shard ${shardLabel(i)}`);
      drawShardStripToCanvas(canvas, shard, 16);
      card.append(canvas);
    } else {
      const preview = document.createElement("div");
      preview.className = "shard-hex-preview tabular";
      if (!isParity) {
        const start = i * enc.shardSize;
        const validCount = Math.max(0, Math.min(enc.shardSize, enc.originalLen - start));
        const textPart = TEXT_DECODER.decode(shard.subarray(0, validCount));
        preview.textContent = `"${textPart}"`;
        const padCount = enc.shardSize - validCount;
        if (padCount > 0) {
          const padSpan = document.createElement("span");
          padSpan.className = "pad-tag";
          padSpan.textContent = ` +${padCount}B pad(0x00)`;
          preview.append(padSpan);
        }
      } else {
        preview.textContent = fmtBytesHex(shard, 18);
      }
      card.append(preview);
    }

    const hashLine = document.createElement("div");
    hashLine.className = "shard-hash-line";
    hashLine.textContent = `${shard.length} B · sha256: ${shortHash(state.manifestHashes[i], 14)}…`;
    card.append(hashLine);

    grid.append(card);
  }
}

/* -------------------------------------------------------------------------- */
/* Step 4: Chaos Lab                                                          */
/* -------------------------------------------------------------------------- */

function initStep4() {
  document.getElementById("lab-kill-m").addEventListener("click", () => {
    state.offline = new Set();
    for (let i = 0; i < state.m; i += 1) {
      state.offline.add(i === 0 ? 1 : state.k + i - 1);
    }
    renderStep4();
  });

  document.getElementById("lab-kill-break").addEventListener("click", () => {
    state.offline = new Set();
    for (let i = 0; i < Math.min(state.k + state.m, state.m + 1); i += 1) {
      state.offline.add(i);
    }
    renderStep4();
  });

  document.getElementById("lab-reset-drives").addEventListener("click", () => {
    state.offline = new Set();
    state.flipped = new Set();
    renderStep4();
  });

  document.getElementById("lab-sha-toggle").addEventListener("click", () => {
    state.shaVerify = !state.shaVerify;
    renderStep4();
  });
}

function getChaosShards() {
  const enc = state.encoded;
  const rows = [];
  for (let i = 0; i < enc.n; i += 1) {
    if (state.offline.has(i)) {
      rows.push({ idx: i, status: "offline", data: null, hash: null });
      continue;
    }
    const copy = enc.shards[i].slice();
    const isFlipped = state.flipped.has(i);
    if (isFlipped && copy.length > 0) {
      const target = Math.min(copy.length - 1, Math.floor(copy.length / 2));
      copy[target] ^= 0x55;
    }
    const hash = sha256Hex(copy);
    const hashMatch = hash === state.manifestHashes[i];
    if (!hashMatch && state.shaVerify) {
      rows.push({ idx: i, status: "rejected", raw: copy, data: null, hash });
    } else if (!hashMatch && !state.shaVerify) {
      rows.push({ idx: i, status: "corrupt", raw: copy, data: copy, hash });
    } else {
      rows.push({ idx: i, status: "ok", raw: copy, data: copy, hash });
    }
  }
  return rows;
}

function renderStep4() {
  if (!state.encoded) runEncode();
  const enc = state.encoded;
  const shaBtn = document.getElementById("lab-sha-toggle");
  shaBtn.setAttribute("aria-pressed", String(state.shaVerify));
  shaBtn.textContent = `SHA-256 Verification: ${state.shaVerify ? "ON" : "OFF"}`;

  const chaosRows = getChaosShards();
  const usableCount = chaosRows.filter((r) => r.data !== null).length;
  const corruptUnchecked = chaosRows.filter((r) => r.status === "corrupt").length;
  const rejectedCount = chaosRows.filter((r) => r.status === "rejected").length;

  const status = document.getElementById("lab-chaos-status");
  status.className = "status-banner";
  status.innerHTML = "";
  const title = document.createElement("strong");
  const desc = document.createElement("span");

  if (usableCount < enc.k) {
    status.classList.add("is-lost");
    title.textContent = `Unrecoverable · ${usableCount} valid shards < ${enc.k} needed`;
    desc.textContent =
      rejectedCount > 0
        ? `SHA-256 rejected ${rejectedCount} corrupted shard(s), dropping valid shards below k = ${enc.k}. Restore a drive to recover.`
        : `Too many drives are offline. Restore at least ${enc.k - usableCount} drive(s) to recover.`;
  } else if (corruptUnchecked > 0) {
    status.classList.add("is-degraded");
    title.textContent = `Warning · ${corruptUnchecked} silently corrupted shard(s) unchecked!`;
    desc.textContent = `SHA-256 verification is OFF — corrupted shards will poison reconstruction in Step 5.`;
  } else if (state.offline.size === 0 && rejectedCount === 0) {
    title.textContent = `Healthy · All ${enc.n} shards online and verified`;
    desc.textContent = `Kill up to ${enc.m} drive(s), or flip a bit silently, then advance to Step 5 to watch reconstruction.`;
  } else {
    status.classList.add("is-degraded");
    title.textContent = `Recoverable · ${usableCount} / ${enc.k} needed valid shards`;
    desc.textContent =
      rejectedCount > 0
        ? `SHA-256 caught ${rejectedCount} corrupted shard(s) and treated them as erasures. Exact recovery still works!`
        : `Degraded but safe — Step 5 will invert the surviving ${enc.k}×${enc.k} matrix for exact recovery.`;
  }
  status.append(title, desc);

  const grid = document.getElementById("lab-chaos-shards");
  grid.innerHTML = "";

  for (const row of chaosRows) {
    const isParity = row.idx >= enc.k;
    const isOffline = state.offline.has(row.idx);
    const isFlipped = state.flipped.has(row.idx);

    const card = document.createElement("article");
    card.className = "shard-card";
    if (isParity) card.classList.add("is-parity");
    if (isOffline || row.status === "rejected") card.classList.add("is-offline");
    else if (row.status === "corrupt") card.classList.add("is-flipped");

    const top = document.createElement("div");
    top.className = "shard-card-top";
    const name = document.createElement("span");
    name.className = "shard-name";
    name.textContent = shardLabel(row.idx);

    const badge = document.createElement("span");
    badge.className = "badge";
    if (isOffline) {
      badge.classList.add("badge-danger");
      badge.textContent = "Offline";
    } else if (row.status === "rejected") {
      badge.classList.add("badge-danger");
      badge.textContent = "Hash fail → erased";
    } else if (row.status === "corrupt") {
      badge.classList.add("badge-warn");
      badge.textContent = "Silent bit-flip";
    } else {
      badge.classList.add("badge-ok");
      badge.textContent = isParity ? "Parity OK" : "Data OK";
    }
    top.append(name, badge);
    card.append(top);

    if (state.payloadType === "pixel") {
      const canvas = document.createElement("canvas");
      canvas.className = "shard-canvas";
      if (isOffline) {
        drawByteGridToCanvas(canvas, new Uint8Array(0), 16, 4, { offline: true });
      } else {
        drawShardStripToCanvas(canvas, row.raw, 16);
      }
      card.append(canvas);
    }

    const actions = document.createElement("div");
    actions.className = "chaos-card-actions";

    const killBtn = document.createElement("button");
    killBtn.type = "button";
    killBtn.className = "btn btn-secondary btn-sm";
    killBtn.textContent = isOffline ? "Restore" : "Kill Drive";
    killBtn.addEventListener("click", () => {
      if (isOffline) state.offline.delete(row.idx);
      else state.offline.add(row.idx);
      renderStep4();
    });

    const flipBtn = document.createElement("button");
    flipBtn.type = "button";
    flipBtn.className = "btn btn-ghost btn-sm";
    flipBtn.disabled = isOffline;
    flipBtn.textContent = isFlipped ? "Undo Flip" : "Flip 1 Bit";
    flipBtn.addEventListener("click", () => {
      if (isFlipped) state.flipped.delete(row.idx);
      else state.flipped.add(row.idx);
      renderStep4();
    });

    actions.append(killBtn, flipBtn);
    card.append(actions);
    grid.append(card);
  }
}

/* -------------------------------------------------------------------------- */
/* Step 5: Reconstruct & Verify                                               */
/* -------------------------------------------------------------------------- */

function renderDiffText(container, origBytes, recBytes) {
  container.innerHTML = "";
  for (let i = 0; i < origBytes.length; i += 1) {
    const ch =
      recBytes[i] >= 32 && recBytes[i] <= 126
        ? String.fromCharCode(recBytes[i])
        : "·";
    if (recBytes[i] !== origBytes[i]) {
      const span = document.createElement("span");
      span.className = "diff-bad";
      span.textContent = ch;
      container.append(span);
    } else {
      container.append(document.createTextNode(ch));
    }
  }
}

function renderStep5() {
  if (!state.encoded) runEncode();
  const enc = state.encoded;
  const origBytes = getPayloadBytes();
  const chaosRows = getChaosShards();
  const avail = chaosRows.map((r) => r.data);
  const validCount = avail.filter((s) => s !== null).length;

  const statusEl = document.getElementById("lab-verify-status");
  const actionsEl = document.getElementById("lab-verify-actions");
  const compareEl = document.getElementById("lab-verify-compare");
  const invDetails = document.getElementById("lab-matrix-details");
  const invWrap = document.getElementById("lab-inv-matrix");

  statusEl.className = "status-banner";
  statusEl.innerHTML = "";
  actionsEl.innerHTML = "";
  compareEl.innerHTML = "";
  invWrap.innerHTML = "";

  const title = document.createElement("strong");
  const desc = document.createElement("span");

  if (validCount < enc.k) {
    statusEl.classList.add("is-lost");
    title.textContent = `Cannot reconstruct (${validCount} valid shards < k = ${enc.k})`;
    desc.textContent =
      "Not enough uncorrupted surviving shards remain. Go back to Step 4 and restore drives or undo bit-flips.";
    statusEl.append(title, desc);

    const backBtn = document.createElement("button");
    backBtn.type = "button";
    backBtn.className = "btn btn-primary btn-sm";
    backBtn.textContent = "← Back to Chaos Lab";
    backBtn.addEventListener("click", () => setStep(4));
    actionsEl.append(backBtn);
    invDetails.classList.add("hidden");
    return;
  }

  const t0 = performance.now();
  const rec = reconstruct(avail, enc.k, enc.m, origBytes.length);
  const elapsedMs = performance.now() - t0;
  const recHash = sha256Hex(rec.data);

  let diffCount = 0;
  for (let i = 0; i < origBytes.length; i += 1) {
    if (rec.data[i] !== origBytes[i]) diffCount += 1;
  }
  const exact = diffCount === 0 && recHash === state.origHash;

  if (exact) {
    title.textContent = `Bit-exact recovery · 0 / ${origBytes.length} bytes differed (${elapsedMs.toFixed(2)} ms)`;
    desc.textContent = `Used surviving shards [${rec.survivingIndices
      .map(shardLabel)
      .join(", ")}]. Reconstructed SHA-256 matches original identically.`;
  } else {
    statusEl.classList.add("is-lost");
    title.textContent = `Silent corruption propagated · ${diffCount} / ${origBytes.length} bytes differed!`;
    desc.textContent =
      "A flipped byte slipped past with SHA-256 verification disabled, poisoning both its own data shard and any rebuilt shards.";
    if (!state.shaVerify) {
      const fixBtn = document.createElement("button");
      fixBtn.type = "button";
      fixBtn.className = "btn btn-primary btn-sm";
      fixBtn.textContent = "Enable SHA-256 & Re-Verify";
      fixBtn.addEventListener("click", () => {
        state.shaVerify = true;
        renderStep5();
      });
      actionsEl.append(fixBtn);
    }
  }
  statusEl.append(title, desc);

  const editBtn = document.createElement("button");
  editBtn.type = "button";
  editBtn.className = "btn btn-secondary btn-sm";
  editBtn.textContent = "← Adjust Chaos Lab";
  editBtn.addEventListener("click", () => setStep(4));
  actionsEl.append(editBtn);

  // Side-by-side cards
  const origCard = document.createElement("div");
  origCard.className = "verify-card";
  const origTitle = document.createElement("strong");
  origTitle.textContent = "Original Payload";
  origCard.append(origTitle);

  const recCard = document.createElement("div");
  recCard.className = `verify-card ${exact ? "is-ok" : "is-bad"}`;
  const recTitle = document.createElement("strong");
  recTitle.textContent = exact ? "Reconstructed (Exact Match)" : "Reconstructed (Corrupted)";
  recCard.append(recTitle);

  if (state.payloadType === "pixel") {
    const cOrig = document.createElement("canvas");
    cOrig.className = "pixel-canvas is-lg";
    drawByteGridToCanvas(cOrig, origBytes, 16, 16);
    origCard.append(cOrig);

    const cRec = document.createElement("canvas");
    cRec.className = "pixel-canvas is-lg";
    drawByteGridToCanvas(cRec, rec.data, 16, 16, {
      diffAgainst: origBytes,
      highlightDiff: !exact,
    });
    recCard.append(cRec);
  } else {
    const tOrig = document.createElement("div");
    tOrig.className = "verify-text-box";
    tOrig.textContent = state.textValue;
    origCard.append(tOrig);

    const tRec = document.createElement("div");
    tRec.className = "verify-text-box";
    renderDiffText(tRec, origBytes, rec.data);
    recCard.append(tRec);
  }

  const hOrig = document.createElement("div");
  hOrig.className = "verify-hash";
  hOrig.textContent = `sha256: ${shortHash(state.origHash, 20)}…`;
  origCard.append(hOrig);

  const hRec = document.createElement("div");
  hRec.className = "verify-hash";
  hRec.textContent = `sha256: ${shortHash(recHash, 20)}… ${exact ? "✓" : "≠"}`;
  recCard.append(hRec);

  compareEl.append(origCard, recCard);

  // Inverted k×k matrix table
  invDetails.classList.remove("hidden");
  const table = document.createElement("table");
  table.className = "inv-table tabular";
  for (let r = 0; r < enc.k; r += 1) {
    const tr = document.createElement("tr");
    for (let c = 0; c < enc.k; c += 1) {
      const td = document.createElement("td");
      td.textContent = `0x${rec.invSubMatrix[r][c]
        .toString(16)
        .toUpperCase()
        .padStart(2, "0")}`;
      tr.append(td);
    }
    table.append(tr);
  }
  invWrap.append(table);
}

function renderCurrentStep() {
  if (state.step === 1) renderStep1();
  else if (state.step === 2) renderStep2();
  else if (state.step === 3) renderStep3();
  else if (state.step === 4) renderStep4();
  else if (state.step === 5) renderStep5();
}

function resetLab() {
  state.payloadType = "pixel";
  state.selectedIconId = PIXEL_ICONS[0].id;
  state.textValue = TEXT_PRESETS[0];
  state.k = 4;
  state.m = 2;
  state.offline = new Set();
  state.flipped = new Set();
  state.shaVerify = true;
  state.encoded = null;
  document.getElementById("lab-text-input").value = state.textValue;
  document.getElementById("panel-pixel").classList.remove("hidden");
  document.getElementById("panel-text").classList.add("hidden");
  setStep(1);
}

/* -------------------------------------------------------------------------- */
/* Boot                                                                       */
/* -------------------------------------------------------------------------- */

initStep1();
initStep2();
initStep4();

document.getElementById("lab-back-btn").addEventListener("click", () => {
  setStep(state.step - 1);
});

document.getElementById("lab-next-btn").addEventListener("click", () => {
  if (state.step === 5) resetLab();
  else setStep(state.step + 1);
});

document.getElementById("lab-reset-all").addEventListener("click", resetLab);

for (const pill of document.querySelectorAll(".step-pill[data-go-step]")) {
  pill.addEventListener("click", () => setStep(Number(pill.dataset.goStep)));
}

const hashMatch = location.hash.match(/^#step-([1-5])$/);
setStep(hashMatch ? Number(hashMatch[1]) : 1, {
  scroll: false,
  updateHash: Boolean(hashMatch),
});
