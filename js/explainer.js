// Interactive controllers for index.html (Chapters 0–5 live widgets)

import {
  byteToPoly,
  galAdd,
  galDiv,
  galInv,
  galMul,
  galMulSteps,
} from "./gf256.js";
import { encode, reconstruct } from "./rs.js";
import { sha256Hex, shortHash } from "./sha256.js";

/* -------------------------------------------------------------------------- */
/* Helpers                                                                    */
/* -------------------------------------------------------------------------- */

function fmtSize(mb) {
  if (mb >= 1000) {
    const gb = Number((mb / 1000).toFixed(2));
    return `${gb} GB`;
  }
  const rounded = Number(mb.toFixed(1));
  return `${rounded} MB`;
}

function fmtHex(byte) {
  return `0x${(byte & 0xff).toString(16).toUpperCase().padStart(2, "0")}`;
}

function fmtAscii(byte) {
  const v = byte & 0xff;
  if (v >= 32 && v <= 126) {
    return `'${String.fromCharCode(v)}'`;
  }
  return "non-print";
}

function escapeText(value) {
  const div = document.createElement("div");
  div.textContent = String(value);
  return div.textContent;
}

/* -------------------------------------------------------------------------- */
/* Scroll Reading Progress & Active TOC Highlight                             */
/* -------------------------------------------------------------------------- */

function initScrollTracking() {
  const progressFill = document.getElementById("read-progress");
  let ticking = false;

  const updateProgress = () => {
    ticking = false;
    if (!progressFill) return;
    const doc = document.documentElement;
    const scrollable = doc.scrollHeight - window.innerHeight;
    const ratio = scrollable > 0 ? Math.min(1, Math.max(0, window.scrollY / scrollable)) : 0;
    progressFill.style.width = `${(ratio * 100).toFixed(2)}%`;
  };

  window.addEventListener(
    "scroll",
    () => {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(updateProgress);
      }
    },
    { passive: true }
  );
  window.addEventListener("resize", updateProgress, { passive: true });
  updateProgress();

  const tocLinks = Array.from(document.querySelectorAll(".toc-pill[href^='#']"));
  const sections = tocLinks
    .map((link) => document.querySelector(link.getAttribute("href")))
    .filter(Boolean);

  if (sections.length === 0 || !("IntersectionObserver" in window)) return;

  const setActive = (id) => {
    for (const link of tocLinks) {
      const match = link.getAttribute("href") === `#${id}`;
      link.classList.toggle("is-active", match);
      if (match) {
        link.setAttribute("aria-current", "true");
      } else {
        link.removeAttribute("aria-current");
      }
    }
  };

  const observer = new IntersectionObserver(
    (entries) => {
      const visible = entries
        .filter((e) => e.isIntersecting)
        .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
      if (visible.length > 0) {
        setActive(visible[0].target.id);
      }
    },
    {
      rootMargin: "-25% 0px -55% 0px",
      threshold: [0.05, 0.25, 0.5],
    }
  );

  for (const section of sections) {
    observer.observe(section);
  }
}

/* -------------------------------------------------------------------------- */
/* Chapter 0: Dataset Footprint & Survival Comparator                         */
/* -------------------------------------------------------------------------- */

const TRILEMMA_SCHEMES = [
  {
    id: "raw",
    name: "No Redundancy (Raw 1×)",
    factor: 1.0,
    maxFails: 0,
    efficiency: "100%",
    highlight: false,
    failBadge: "0 failures",
    failClass: "badge-danger",
    overheadNote: "No extra space",
  },
  {
    id: "raid5",
    name: "RAID 5 (4 + 1 XOR Parity)",
    factor: 1.25,
    maxFails: 1,
    efficiency: "80.0%",
    highlight: false,
    failBadge: "1 failure",
    failClass: "badge-warn",
    overheadNote: "1.25× total",
  },
  {
    id: "rs42",
    name: "Reed-Solomon (4 + 2 Shards)",
    factor: 1.5,
    maxFails: 2,
    efficiency: "66.7%",
    highlight: true,
    failBadge: "2 failures",
    failClass: "badge-ok",
    overheadNote: "1.5× total",
  },
  {
    id: "rep3",
    name: "3-Way Replication (3× Mirror)",
    factor: 3.0,
    maxFails: 2,
    efficiency: "33.3%",
    highlight: false,
    failBadge: "2 failures",
    failClass: "badge-ok",
    overheadNote: "3.0× total",
  },
];

function initTrilemmaComparator() {
  const slider = document.getElementById("trilemma-size");
  const sizeOut = document.getElementById("trilemma-size-out");
  const list = document.getElementById("trilemma-list");
  const savingsOut = document.getElementById("trilemma-savings");

  if (!slider || !list) return;

  const rowRefs = new Map();

  for (const scheme of TRILEMMA_SCHEMES) {
    const row = document.createElement("div");
    row.className = `scheme-row${scheme.highlight ? " is-highlight" : ""}`;

    const head = document.createElement("div");
    head.className = "scheme-row-head";

    const name = document.createElement("span");
    name.className = "scheme-name";
    name.textContent = scheme.name;

    const badges = document.createElement("div");
    badges.className = "scheme-badges";

    const failBadge = document.createElement("span");
    failBadge.className = `badge ${scheme.failClass}`;
    failBadge.textContent = `Survives ${scheme.failBadge}`;

    const effBadge = document.createElement("span");
    effBadge.className = "badge";
    effBadge.textContent = `${scheme.efficiency} usable`;

    badges.append(failBadge, effBadge);
    head.append(name, badges);

    const track = document.createElement("div");
    track.className = "bar-track";
    track.setAttribute("aria-hidden", "true");

    const dataSeg = document.createElement("div");
    dataSeg.className = "bar-seg data";

    const overheadSeg = document.createElement("div");
    overheadSeg.className = "bar-seg overhead";

    track.append(dataSeg, overheadSeg);

    const meta = document.createElement("div");
    meta.className = "scheme-meta tabular";

    const totalEl = document.createElement("strong");
    const splitEl = document.createElement("span");
    meta.append(totalEl, splitEl);

    row.append(head, track, meta);
    list.append(row);

    rowRefs.set(scheme.id, { dataSeg, overheadSeg, totalEl, splitEl });
  }

  const render = () => {
    const size = Number(slider.value) || 400;
    const maxTotal = size * 3.0;

    if (sizeOut) sizeOut.textContent = fmtSize(size);

    for (const scheme of TRILEMMA_SCHEMES) {
      const refs = rowRefs.get(scheme.id);
      const total = size * scheme.factor;
      const extra = total - size;
      const dataPct = (size / maxTotal) * 100;
      const extraPct = (extra / maxTotal) * 100;

      refs.dataSeg.style.width = `${dataPct.toFixed(2)}%`;
      refs.overheadSeg.style.width = `${extraPct.toFixed(2)}%`;
      refs.totalEl.textContent = `Total storage: ${fmtSize(total)} (${scheme.overheadNote})`;
      refs.splitEl.textContent = `${fmtSize(size)} data + ${fmtSize(extra)} redundancy`;
    }

    if (savingsOut) {
      const rsTotal = size * 1.5;
      const repTotal = size * 3.0;
      const saved = repTotal - rsTotal;
      savingsOut.innerHTML = "";
      const left = document.createElement("span");
      left.textContent = `RS (4+2) matches 3× Replication's 2-failure tolerance using half the storage.`;
      const right = document.createElement("span");
      right.className = "mono tabular";
      right.textContent = `Saves ${fmtSize(saved)}`;
      savingsOut.append(left, right);
    }
  };

  slider.addEventListener("input", render);
  render();
}

/* -------------------------------------------------------------------------- */
/* Chapter 1A: Interactive RAID Drive-Bay Simulator                           */
/* -------------------------------------------------------------------------- */

const RAID_MODES = {
  raid0: {
    label: "RAID 0",
    maxFails: 0,
    overhead: "1.0×",
    usable: "100%",
    drives: [
      { id: "D0", role: "Data", kind: "data" },
      { id: "D1", role: "Data", kind: "data" },
      { id: "D2", role: "Data", kind: "data" },
      { id: "D3", role: "Data", kind: "data" },
    ],
    summary:
      "Fastest striping with zero redundancy — losing any 1 drive destroys the entire array.",
  },
  raid1: {
    label: "RAID 1 (3×)",
    maxFails: 2,
    overhead: "3.0×",
    usable: "33%",
    drives: [
      { id: "C1", role: "Primary", kind: "data" },
      { id: "C2", role: "Mirror", kind: "parity" },
      { id: "C3", role: "Mirror", kind: "parity" },
    ],
    summary:
      "Simple full mirroring — survives any 2 failures, but triples total storage cost.",
  },
  raid5: {
    label: "RAID 5",
    maxFails: 1,
    overhead: "1.25×",
    usable: "80%",
    drives: [
      { id: "D0", role: "Data", kind: "data" },
      { id: "D1", role: "Data", kind: "data" },
      { id: "D2", role: "Data", kind: "data" },
      { id: "D3", role: "Data", kind: "data" },
      { id: "P", role: "XOR Parity", kind: "parity" },
    ],
    summary:
      "Single XOR parity — survives any 1 failure, but a 2nd failure destroys the array.",
  },
  raid6: {
    label: "RAID 6",
    maxFails: 2,
    overhead: "1.5×",
    usable: "67%",
    drives: [
      { id: "D0", role: "Data", kind: "data" },
      { id: "D1", role: "Data", kind: "data" },
      { id: "D2", role: "Data", kind: "data" },
      { id: "D3", role: "Data", kind: "data" },
      { id: "P", role: "Parity P", kind: "parity" },
      { id: "Q", role: "Parity Q", kind: "parity" },
    ],
    summary:
      "Dual independent parity (P + Q) — survives any 2 failures at half the space of 3× mirroring.",
  },
};

function createDriveSvg() {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.8");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("class", "drive-icon");
  svg.setAttribute("aria-hidden", "true");

  const rect = document.createElementNS(ns, "rect");
  rect.setAttribute("x", "3");
  rect.setAttribute("y", "4");
  rect.setAttribute("width", "18");
  rect.setAttribute("height", "16");
  rect.setAttribute("rx", "2.5");

  const line = document.createElementNS(ns, "line");
  line.setAttribute("x1", "3");
  line.setAttribute("y1", "14");
  line.setAttribute("x2", "21");
  line.setAttribute("y2", "14");

  const dot = document.createElementNS(ns, "circle");
  dot.setAttribute("cx", "17");
  dot.setAttribute("cy", "17");
  dot.setAttribute("r", "1");
  dot.setAttribute("fill", "currentColor");

  svg.append(rect, line, dot);
  return svg;
}

function initRaidSimulator() {
  const modeButtons = Array.from(document.querySelectorAll("[data-raid-mode]"));
  const bay = document.getElementById("raid-drive-bay");
  const statusEl = document.getElementById("raid-status");
  const metricTolerance = document.getElementById("raid-metric-tol");
  const metricOverhead = document.getElementById("raid-metric-ovh");
  const metricUsable = document.getElementById("raid-metric-eff");
  const kill1Btn = document.getElementById("raid-kill-1");
  const kill2Btn = document.getElementById("raid-kill-2");
  const resetBtn = document.getElementById("raid-reset");

  if (!bay || !statusEl || modeButtons.length === 0) return;

  let currentMode = "raid5";
  let failedIndices = new Set();

  const render = () => {
    const cfg = RAID_MODES[currentMode];

    for (const btn of modeButtons) {
      btn.setAttribute("aria-pressed", String(btn.dataset.raidMode === currentMode));
    }

    if (metricTolerance) {
      metricTolerance.textContent =
        cfg.maxFails === 0
          ? "0 drives"
          : `${cfg.maxFails} ${cfg.maxFails === 1 ? "drive" : "drives"}`;
    }
    if (metricOverhead) metricOverhead.textContent = cfg.overhead;
    if (metricUsable) metricUsable.textContent = cfg.usable;

    bay.innerHTML = "";
    cfg.drives.forEach((drive, idx) => {
      const isFailed = failedIndices.has(idx);
      const card = document.createElement("button");
      card.type = "button";
      card.className = "drive-card";
      if (drive.kind === "parity") card.classList.add("is-parity");
      if (isFailed) card.classList.add("is-failed");
      card.setAttribute("aria-pressed", String(isFailed));
      card.setAttribute(
        "aria-label",
        `${drive.id} (${drive.role}) — currently ${isFailed ? "offline" : "online"}. Click to toggle.`
      );

      const slot = document.createElement("span");
      slot.className = "drive-slot";
      slot.textContent = drive.id;

      const role = document.createElement("span");
      role.className = "drive-role";
      role.textContent = drive.role;

      const state = document.createElement("span");
      state.className = "drive-state";
      state.textContent = isFailed ? "OFFLINE" : "ONLINE";

      card.append(createDriveSvg(), slot, role, state);
      card.addEventListener("click", () => {
        if (failedIndices.has(idx)) {
          failedIndices.delete(idx);
        } else {
          failedIndices.add(idx);
        }
        render();
      });
      bay.append(card);
    });

    const fails = failedIndices.size;
    statusEl.className = "status-banner";
    statusEl.innerHTML = "";

    const title = document.createElement("strong");
    const desc = document.createElement("span");

    if (fails === 0) {
      title.textContent = `${cfg.label} · Healthy (0 / ${cfg.drives.length} offline)`;
      desc.textContent = cfg.summary;
    } else if (fails <= cfg.maxFails) {
      statusEl.classList.add("is-degraded");
      const remaining = cfg.maxFails - fails;
      title.textContent = `${cfg.label} · Degraded but surviving (${fails} / ${cfg.maxFails} tolerated)`;
      desc.textContent =
        remaining === 0
          ? `All data is still recoverable right now — but zero fault margin remains. One more failure will cause data loss.`
          : `All data is still readable and reconstructible. You can lose ${remaining} more ${
              remaining === 1 ? "drive" : "drives"
            }.`;
    } else {
      statusEl.classList.add("is-lost");
      title.textContent = `${cfg.label} · Data lost (${fails} offline > ${cfg.maxFails} tolerated)`;
      desc.textContent = `Not enough surviving information remains to reconstruct the original data. ${
        currentMode === "raid5"
          ? "This is exactly why systems upgrade from single XOR parity (RAID 5) to dual parity (RAID 6) or Reed-Solomon."
          : currentMode === "raid0"
            ? "Striping spreads data with zero redundancy, so losing a single drive breaks the entire volume."
            : "Every redundancy scheme has a hard mathematical ceiling set by its parity budget."
      }`;
    }

    statusEl.append(title, desc);
  };

  for (const btn of modeButtons) {
    btn.addEventListener("click", () => {
      currentMode = btn.dataset.raidMode;
      failedIndices = new Set();
      render();
    });
  }

  if (kill1Btn) {
    kill1Btn.addEventListener("click", () => {
      const len = RAID_MODES[currentMode].drives.length;
      if (failedIndices.size >= len) return;
      for (let i = 0; i < len; i += 1) {
        if (!failedIndices.has(i)) {
          failedIndices.add(i);
          break;
        }
      }
      render();
    });
  }

  if (kill2Btn) {
    kill2Btn.addEventListener("click", () => {
      const cfg = RAID_MODES[currentMode];
      failedIndices = new Set();
      if (cfg.drives.length >= 2) {
        failedIndices.add(1);
        failedIndices.add(Math.min(2, cfg.drives.length - 1));
      }
      render();
    });
  }

  if (resetBtn) {
    resetBtn.addEventListener("click", () => {
      failedIndices = new Set();
      render();
    });
  }

  render();
}

/* -------------------------------------------------------------------------- */
/* Chapter 1B: Live Bit-Level XOR Strip (RAID 5 Recovery vs. Ambiguity)       */
/* -------------------------------------------------------------------------- */

const DEFAULT_XOR_BYTES = [0x52, 0x41, 0x49]; // 'R', 'A', 'I' -> P = 0x5A ('Z')

function buildDistinctCandidates(actualB, xorBC) {
  const candidates = [];
  const seen = new Set();
  const pool = [actualB, 0x00, 0xff, 0x41, 0x55, 0x2a];

  for (const b of pool) {
    const cleanB = b & 0xff;
    if (seen.has(cleanB)) continue;
    seen.add(cleanB);
    candidates.push({
      b: cleanB,
      c: (cleanB ^ xorBC) & 0xff,
      isActual: cleanB === actualB,
    });
    if (candidates.length === 3) break;
  }
  return candidates;
}

function initXorLab() {
  const rowsContainer = document.getElementById("xor-rows");
  const resultEl = document.getElementById("xor-result");
  const modeButtons = Array.from(document.querySelectorAll("[data-xor-fault]"));
  const resetBtn = document.getElementById("xor-reset");

  if (!rowsContainer || !resultEl) return;

  let bytes = [...DEFAULT_XOR_BYTES]; // [A, B, C]
  let faultMode = "none"; // "none" | "one" | "two"

  const renderRow = ({ label, sub, value, isParity, isErased, onToggleBit }) => {
    const row = document.createElement("div");
    row.className = "xor-row";
    if (isParity) row.classList.add("is-parity");
    if (isErased) row.classList.add("is-erased");

    const labelEl = document.createElement("div");
    labelEl.className = "xor-row-label";
    const strong = document.createElement("strong");
    strong.textContent = label;
    const subSpan = document.createElement("span");
    subSpan.textContent = sub;
    labelEl.append(strong, subSpan);

    const bitsEl = document.createElement("div");
    bitsEl.className = "xor-bits";

    for (let col = 0; col < 8; col += 1) {
      const bitPos = 7 - col;
      const bitVal = (value >> bitPos) & 1;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "bit-btn";
      if (!isErased && bitVal === 1) btn.classList.add("is-one");
      btn.textContent = isErased ? "?" : String(bitVal);
      if (isParity || isErased) {
        btn.disabled = true;
        btn.setAttribute(
          "aria-label",
          isErased
            ? `${label} bit ${bitPos} erased`
            : `${label} bit ${bitPos} is ${bitVal}`
        );
      } else {
        btn.setAttribute(
          "aria-label",
          `Toggle ${label} bit ${bitPos}, currently ${bitVal}`
        );
        btn.addEventListener("click", () => onToggleBit(bitPos));
      }
      bitsEl.append(btn);
    }

    const meta = document.createElement("div");
    meta.className = "xor-byte-meta tabular";
    if (isErased) {
      meta.textContent = "LOST";
      const subMeta = document.createElement("span");
      subMeta.textContent = "erased";
      meta.append(subMeta);
    } else {
      meta.textContent = fmtHex(value);
      const subMeta = document.createElement("span");
      subMeta.textContent = fmtAscii(value);
      meta.append(subMeta);
    }

    row.append(labelEl, bitsEl, meta);
    return row;
  };

  const render = () => {
    const [a, b, c] = bytes;
    const p = (a ^ b ^ c) & 0xff;

    for (const btn of modeButtons) {
      btn.setAttribute("aria-pressed", String(btn.dataset.xorFault === faultMode));
    }

    rowsContainer.innerHTML = "";

    const indicesRow = document.createElement("div");
    indicesRow.className = "xor-bit-indices";
    indicesRow.setAttribute("aria-hidden", "true");
    const spacerL = document.createElement("div");
    const inner = document.createElement("div");
    inner.className = "xor-bit-indices-inner";
    for (let i = 7; i >= 0; i -= 1) {
      const s = document.createElement("span");
      s.textContent = `b${i}`;
      inner.append(s);
    }
    const spacerR = document.createElement("div");
    indicesRow.append(spacerL, inner, spacerR);
    rowsContainer.append(indicesRow);

    rowsContainer.append(
      renderRow({
        label: "Drive A",
        sub: "data byte",
        value: a,
        isParity: false,
        isErased: false,
        onToggleBit: (bitPos) => {
          bytes[0] ^= 1 << bitPos;
          render();
        },
      }),
      renderRow({
        label: "Drive B",
        sub: faultMode === "none" ? "data byte" : "offline",
        value: b,
        isParity: false,
        isErased: faultMode === "one" || faultMode === "two",
        onToggleBit: (bitPos) => {
          bytes[1] ^= 1 << bitPos;
          render();
        },
      }),
      renderRow({
        label: "Drive C",
        sub: faultMode === "two" ? "offline" : "data byte",
        value: c,
        isParity: false,
        isErased: faultMode === "two",
        onToggleBit: (bitPos) => {
          bytes[2] ^= 1 << bitPos;
          render();
        },
      })
    );

    const divider = document.createElement("div");
    divider.className = "xor-divider";
    divider.setAttribute("aria-hidden", "true");
    rowsContainer.append(divider);

    rowsContainer.append(
      renderRow({
        label: "Parity P",
        sub: "A ⊕ B ⊕ C",
        value: p,
        isParity: true,
        isErased: false,
      })
    );

    resultEl.className = "xor-result";
    resultEl.innerHTML = "";

    const title = document.createElement("div");
    title.className = "xor-result-title";
    const eq = document.createElement("div");
    eq.className = "xor-eq tabular";

    if (faultMode === "none") {
      title.textContent = "All drives online · Parity invariant holds";
      eq.textContent = `${fmtHex(a)} (${fmtAscii(a)}) ⊕ ${fmtHex(b)} (${fmtAscii(
        b
      )}) ⊕ ${fmtHex(c)} (${fmtAscii(c)}) = ${fmtHex(p)} (${fmtAscii(p)})`;
      const note = document.createElement("span");
      note.textContent =
        "Click any bit on Drives A, B, or C to see Parity P update instantly.";
      resultEl.append(title, eq, note);
    } else if (faultMode === "one") {
      const recovered = (a ^ c ^ p) & 0xff;
      resultEl.classList.add("is-ok");
      title.textContent = "1 drive lost · Exact recovery guaranteed";
      eq.textContent = `B = A ⊕ C ⊕ P = ${fmtHex(a)} ⊕ ${fmtHex(c)} ⊕ ${fmtHex(
        p
      )} = ${fmtHex(recovered)} (${fmtAscii(recovered)})`;
      const note = document.createElement("span");
      note.textContent = `Recovered binary ${recovered
        .toString(2)
        .padStart(8, "0")} — matches original Drive B byte-for-byte (100% exact).`;
      resultEl.append(title, eq, note);
    } else {
      const xorBC = (a ^ p) & 0xff;
      resultEl.classList.add("is-lost");
      title.textContent = "2 drives lost · Unrecoverable (256 valid solutions)";
      eq.textContent = `B ⊕ C = A ⊕ P = ${fmtHex(a)} ⊕ ${fmtHex(p)} = ${fmtHex(xorBC)}`;

      const desc = document.createElement("span");
      desc.textContent =
        "One XOR equation cannot solve two unknown bytes. All 3 pairs below satisfy the exact same surviving drives:";

      const grid = document.createElement("div");
      grid.className = "ambiguity-grid";
      const candidates = buildDistinctCandidates(b, xorBC);
      for (const cand of candidates) {
        const card = document.createElement("div");
        card.className = "ambiguity-card tabular";
        const tag = document.createElement("span");
        tag.textContent = cand.isActual ? "Actual pair" : "Also valid";
        const pairText = document.createTextNode(
          escapeText(`B=${fmtHex(cand.b)} C=${fmtHex(cand.c)}`)
        );
        card.append(tag, pairText);
        grid.append(card);
      }
      resultEl.append(title, eq, desc, grid);
    }
  };

  for (const btn of modeButtons) {
    btn.addEventListener("click", () => {
      faultMode = btn.dataset.xorFault;
      render();
    });
  }

  if (resetBtn) {
    resetBtn.addEventListener("click", () => {
      bytes = [...DEFAULT_XOR_BYTES];
      faultMode = "none";
      render();
    });
  }

  render();
}

/* -------------------------------------------------------------------------- */
/* Chapter 2A: Polynomial Curve Erasure Visualizer                            */
/* -------------------------------------------------------------------------- */

const POLY_MODES = {
  parabola: {
    k: 3,
    m: 2,
    n: 5,
    xMax: 4,
    yMin: 0,
    yMax: 5.5,
    fn: (x) => 0.5 * x * x - 1.5 * x + 2.5,
    ghostScales: [-0.35, 0.3, 0.72],
    labels: ["D0", "D1", "D2", "P0", "P1"],
  },
  line: {
    k: 2,
    m: 2,
    n: 4,
    xMax: 3,
    yMin: 0,
    yMax: 4.5,
    fn: (x) => 0.7 * x + 1.4,
    ghostScales: [-0.55, 0.45, 0.95],
    labels: ["D0", "D1", "P0", "P1"],
  },
};

function initPolynomialViz() {
  const svg = document.getElementById("poly-svg");
  const btnsContainer = document.getElementById("poly-point-btns");
  const statusEl = document.getElementById("poly-status");
  const modeBtns = Array.from(document.querySelectorAll("[data-poly-mode]"));
  const eraseMBtn = document.getElementById("poly-erase-m");
  const eraseBreakBtn = document.getElementById("poly-erase-break");
  const resetBtn = document.getElementById("poly-reset");

  if (!svg || !btnsContainer || !statusEl) return;

  const NS = "http://www.w3.org/2000/svg";
  const W = 560;
  const H = 280;
  const PAD = { top: 24, right: 28, bottom: 34, left: 42 };
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;

  let mode = "parabola";
  let erased = new Set();

  const el = (tag, attrs = {}) => {
    const node = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      node.setAttribute(k, String(v));
    }
    return node;
  };

  const buildPath = (fn, xMax, sx, sy, samples = 96) => {
    let d = "";
    for (let i = 0; i <= samples; i += 1) {
      const x = (xMax * i) / samples;
      const y = fn(x);
      d += `${i === 0 ? "M" : "L"}${sx(x).toFixed(1)},${sy(y).toFixed(1)} `;
    }
    return d.trim();
  };

  const render = () => {
    const cfg = POLY_MODES[mode];
    const surviving = [];
    for (let x = 0; x < cfg.n; x += 1) {
      if (!erased.has(x)) surviving.push(x);
    }
    const locked = surviving.length >= cfg.k;

    for (const btn of modeBtns) {
      btn.setAttribute("aria-pressed", String(btn.dataset.polyMode === mode));
    }

    const sx = (x) => PAD.left + (x / cfg.xMax) * plotW;
    const sy = (y) => PAD.top + plotH - ((y - cfg.yMin) / (cfg.yMax - cfg.yMin)) * plotH;

    svg.innerHTML = "";

    // Gridlines
    for (let y = Math.ceil(cfg.yMin); y <= Math.floor(cfg.yMax); y += 1) {
      svg.append(
        el("line", {
          x1: PAD.left,
          y1: sy(y),
          x2: W - PAD.right,
          y2: sy(y),
          class: "poly-grid-line",
        })
      );
      const t = el("text", {
        x: PAD.left - 8,
        y: sy(y) + 4,
        "text-anchor": "end",
        class: "poly-axis-label",
      });
      t.textContent = String(y);
      svg.append(t);
    }

    for (let x = 0; x <= cfg.xMax; x += 1) {
      svg.append(
        el("line", {
          x1: sx(x),
          y1: PAD.top,
          x2: sx(x),
          y2: H - PAD.bottom,
          class: "poly-grid-line",
        })
      );
      const t = el("text", {
        x: sx(x),
        y: H - PAD.bottom + 18,
        "text-anchor": "middle",
        class: "poly-axis-label",
      });
      t.textContent = `x=${x}`;
      svg.append(t);
    }

    svg.append(
      el("line", {
        x1: PAD.left,
        y1: H - PAD.bottom,
        x2: W - PAD.right,
        y2: H - PAD.bottom,
        class: "poly-axis",
      }),
      el("line", {
        x1: PAD.left,
        y1: PAD.top,
        x2: PAD.left,
        y2: H - PAD.bottom,
        class: "poly-axis",
      })
    );

    const clipId = `poly-clip-${mode}`;
    const defs = el("defs");
    const clip = el("clipPath", { id: clipId });
    clip.append(
      el("rect", { x: PAD.left - 4, y: PAD.top - 4, width: plotW + 8, height: plotH + 8 })
    );
    defs.append(clip);
    svg.append(defs);

    const curveGroup = el("g", { "clip-path": `url(#${clipId})` });

    if (locked) {
      curveGroup.append(
        el("path", { d: buildPath(cfg.fn, cfg.xMax, sx, sy), class: "poly-curve" })
      );
      for (const x of erased) {
        curveGroup.append(
          el("line", {
            x1: sx(x),
            y1: H - PAD.bottom,
            x2: sx(x),
            y2: sy(cfg.fn(x)),
            class: "poly-drop",
          })
        );
      }
    } else {
      // Every ghost curve passes through ALL surviving points:
      // g(x) = p(x) + scale * prod_{s in surviving} (x - s)
      cfg.ghostScales.forEach((scale, idx) => {
        const ghostFn = (x) => {
          let basis = 1;
          for (const s of surviving) {
            basis *= x - s;
          }
          const damp = surviving.length === 0 ? 0.2 : surviving.length === 1 ? 0.45 : 1;
          return cfg.fn(x) + scale * damp * basis;
        };
        curveGroup.append(
          el("path", {
            d: buildPath(ghostFn, cfg.xMax, sx, sy),
            class: `poly-curve-ghost g${idx + 1}`,
          })
        );
      });
    }
    svg.append(curveGroup);

    // Interactive SVG points
    for (let x = 0; x < cfg.n; x += 1) {
      const isParity = x >= cfg.k;
      const isErased = erased.has(x);
      const y = cfg.fn(x);
      const cx = sx(x);
      const cy = sy(y);

      const g = el("g", {
        class: "poly-point",
        role: "button",
        tabindex: "0",
        "aria-label": `${cfg.labels[x]} at x=${x}, y=${y.toFixed(1)} — ${
          isErased ? "erased" : "online"
        }. Click to toggle.`,
      });
      const toggle = () => {
        if (erased.has(x)) erased.delete(x);
        else erased.add(x);
        render();
      };
      g.addEventListener("click", toggle);
      g.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          toggle();
        }
      });

      g.append(el("circle", { cx, cy, r: 18, class: "poly-point-hit" }));
      const dotClass = isErased
        ? locked
          ? "poly-point-dot is-erased-ok"
          : "poly-point-dot is-erased-bad"
        : isParity
          ? "poly-point-dot is-parity"
          : "poly-point-dot is-data";
      g.append(el("circle", { cx, cy, r: isErased ? 8.5 : 7.5, class: dotClass }));

      const lbl = el("text", {
        x: cx,
        y: cy < PAD.top + 18 ? cy + 20 : cy - 13,
        class: "poly-point-label",
      });
      lbl.textContent = isErased ? `${cfg.labels[x]}?` : cfg.labels[x];
      g.append(lbl);
      svg.append(g);
    }

    // Accessible HTML toggle buttons synced with SVG points
    btnsContainer.innerHTML = "";
    for (let x = 0; x < cfg.n; x += 1) {
      const isParity = x >= cfg.k;
      const isErased = erased.has(x);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "point-toggle-btn";
      if (isParity) btn.classList.add("is-parity");
      if (isErased) btn.classList.add("is-erased");
      btn.setAttribute("aria-pressed", String(isErased));
      btn.textContent = cfg.labels[x];
      const sub = document.createElement("span");
      sub.textContent = isErased ? "ERASED" : `y=${cfg.fn(x).toFixed(1)}`;
      btn.append(sub);
      btn.addEventListener("click", () => {
        if (erased.has(x)) erased.delete(x);
        else erased.add(x);
        render();
      });
      btnsContainer.append(btn);
    }

    statusEl.className = "status-banner";
    statusEl.innerHTML = "";
    const title = document.createElement("strong");
    const desc = document.createElement("span");
    if (locked) {
      title.textContent = `Unique curve locked (${surviving.length} / ${cfg.k} required points survive)`;
      desc.textContent =
        erased.size === 0
          ? `All ${cfg.n} points are online. Try erasing any ${cfg.m} points (data or parity) — the curve cannot move.`
          : `All ${erased.size} erased point${
              erased.size === 1 ? "" : "s"
            } (${Array.from(erased)
              .sort((a, b) => a - b)
              .map((i) => cfg.labels[i])
              .join(", ")}) are uniquely recovered on the exact curve.`;
    } else {
      statusEl.classList.add("is-lost");
      title.textContent = `Ambiguous (${surviving.length} survive < ${cfg.k} required)`;
      desc.textContent = `Infinitely many curves fit only ${surviving.length} point${
        surviving.length === 1 ? "" : "s"
      } — 3 different dashed curves pass through every surviving dot. Original erased values cannot be distinguished.`;
    }
    statusEl.append(title, desc);
  };

  for (const btn of modeBtns) {
    btn.addEventListener("click", () => {
      mode = btn.dataset.polyMode;
      erased = new Set();
      render();
    });
  }

  if (eraseMBtn) {
    eraseMBtn.addEventListener("click", () => {
      const cfg = POLY_MODES[mode];
      erased = new Set();
      for (let i = 0; i < cfg.m; i += 1) {
        erased.add(i === 0 ? 1 : cfg.n - 1);
      }
      render();
    });
  }

  if (eraseBreakBtn) {
    eraseBreakBtn.addEventListener("click", () => {
      const cfg = POLY_MODES[mode];
      erased = new Set();
      for (let i = 0; i < Math.min(cfg.n, cfg.m + 1); i += 1) {
        erased.add(i);
      }
      render();
    });
  }

  if (resetBtn) {
    resetBtn.addEventListener("click", () => {
      erased = new Set();
      render();
    });
  }

  render();
}

/* -------------------------------------------------------------------------- */
/* Chapter 2B: (k, m) Storage & Tolerance Calculator                          */
/* -------------------------------------------------------------------------- */

function initKmCalculator() {
  const kSlider = document.getElementById("km-k");
  const mSlider = document.getElementById("km-m");
  const kOut = document.getElementById("km-k-out");
  const mOut = document.getElementById("km-m-out");
  const strip = document.getElementById("km-shard-strip");
  const presetBtns = Array.from(document.querySelectorAll("[data-km-preset]"));
  const sizeBtns = Array.from(document.querySelectorAll("[data-km-size]"));
  const totalNEl = document.getElementById("km-total-n");
  const overheadEl = document.getElementById("km-overhead");
  const usableEl = document.getElementById("km-usable");
  const survivesEl = document.getElementById("km-survives");
  const perShardEl = document.getElementById("km-per-shard");
  const totalSizeEl = document.getElementById("km-total-size");
  const savingsEl = document.getElementById("km-savings");

  if (!kSlider || !mSlider || !strip) return;

  let payloadMB = 400;

  const render = () => {
    const k = Number(kSlider.value) || 4;
    const m = Number(mSlider.value) || 2;
    const n = k + m;
    const factor = n / k;
    const usablePct = (k / n) * 100;
    const perShard = payloadMB / k;
    const totalStored = payloadMB * factor;
    const repFactor = m + 1;
    const repTotal = payloadMB * repFactor;
    const saved = repTotal - totalStored;

    if (kOut) kOut.textContent = String(k);
    if (mOut) mOut.textContent = String(m);
    if (totalNEl) totalNEl.textContent = String(n);
    if (overheadEl) overheadEl.textContent = `${factor.toFixed(2)}×`;
    if (usableEl) usableEl.textContent = `${usablePct.toFixed(1)}%`;
    if (survivesEl) survivesEl.textContent = `Any ${m}`;
    if (perShardEl) perShardEl.textContent = fmtSize(perShard);
    if (totalSizeEl) totalSizeEl.textContent = fmtSize(totalStored);

    for (const btn of presetBtns) {
      btn.setAttribute("aria-pressed", String(btn.dataset.kmPreset === `${k},${m}`));
    }
    for (const btn of sizeBtns) {
      btn.setAttribute("aria-pressed", String(Number(btn.dataset.kmSize) === payloadMB));
    }

    strip.innerHTML = "";
    for (let i = 0; i < k; i += 1) {
      const chip = document.createElement("span");
      chip.className = "km-chip";
      chip.textContent = `D${i}`;
      strip.append(chip);
    }
    for (let i = 0; i < m; i += 1) {
      const chip = document.createElement("span");
      chip.className = "km-chip is-parity";
      chip.textContent = `P${i}`;
      strip.append(chip);
    }

    if (savingsEl) {
      savingsEl.innerHTML = "";
      const left = document.createElement("span");
      left.textContent = `vs. ${repFactor}× replication (${fmtSize(repTotal)}) for the same ${m}-failure tolerance:`;
      const right = document.createElement("span");
      right.className = "mono tabular";
      right.textContent = saved >= 0 ? `Saves ${fmtSize(saved)}` : `${fmtSize(-saved)} more`;
      savingsEl.append(left, right);
    }
  };

  kSlider.addEventListener("input", render);
  mSlider.addEventListener("input", render);

  for (const btn of presetBtns) {
    btn.addEventListener("click", () => {
      const [k, m] = btn.dataset.kmPreset.split(",");
      kSlider.value = k;
      mSlider.value = m;
      render();
    });
  }

  for (const btn of sizeBtns) {
    btn.addEventListener("click", () => {
      payloadMB = Number(btn.dataset.kmSize) || 400;
      render();
    });
  }

  render();
}

/* -------------------------------------------------------------------------- */
/* Chapter 3: GF(2^8) Byte Arithmetic Playground (0x11d)                      */
/* -------------------------------------------------------------------------- */

function initGfPlayground() {
  const aNum = document.getElementById("gf-a-num");
  const aRange = document.getElementById("gf-a-range");
  const bNum = document.getElementById("gf-b-num");
  const bRange = document.getElementById("gf-b-range");
  const aRepr = document.getElementById("gf-a-repr");
  const bRepr = document.getElementById("gf-b-repr");
  const opsGrid = document.getElementById("gf-ops-grid");
  const stepsBody = document.getElementById("gf-steps-body");
  const presetBtns = Array.from(document.querySelectorAll("[data-gf-preset]"));
  const randomBtn = document.getElementById("gf-random");

  if (!aNum || !bNum || !opsGrid || !stepsBody) return;

  const clampByte = (v) => {
    const n = Number.parseInt(v, 10);
    if (Number.isNaN(n)) return 0;
    return Math.min(255, Math.max(0, n));
  };

  const renderRepr = (target, byte) => {
    target.innerHTML = "";
    const line1 = document.createElement("div");
    line1.textContent = `Hex: ${fmtHex(byte)}  ·  Dec: ${byte}  ·  Bin: ${byte
      .toString(2)
      .padStart(8, "0")}`;
    const poly = document.createElement("div");
    poly.className = "gf-poly-line";
    poly.textContent = byteToPoly(byte);
    target.append(line1, poly);
  };

  const makeOpCard = (label, value, proof, highlight = false) => {
    const card = document.createElement("div");
    card.className = `gf-op-card${highlight ? " is-highlight" : ""}`;
    const l = document.createElement("span");
    l.className = "gf-op-label";
    l.textContent = label;
    const v = document.createElement("span");
    v.className = "gf-op-value";
    v.textContent = value;
    const p = document.createElement("span");
    p.className = "gf-op-proof";
    p.textContent = proof;
    card.append(l, v, p);
    return card;
  };

  const render = () => {
    const a = clampByte(aRange.value);
    const b = clampByte(bRange.value);
    aNum.value = String(a);
    bNum.value = String(b);

    renderRepr(aRepr, a);
    renderRepr(bRepr, b);

    const sum = galAdd(a, b);
    const prod = galMul(a, b);
    const { steps } = galMulSteps(a, b);

    opsGrid.innerHTML = "";
    opsGrid.append(
      makeOpCard("A ⊕ B (Add / Sub)", fmtHex(sum), `${fmtHex(sum)} ⊕ ${fmtHex(b)} = ${fmtHex(galAdd(sum, b))}`),
      makeOpCard("A ⊗ B (GF Mul)", fmtHex(prod), `mod 0x11d (dec ${prod})`, true),
      a === 0
        ? makeOpCard("A⁻¹ (Inverse)", "none", "0 has no inverse in GF(2⁸)")
        : (() => {
            const inv = galInv(a);
            return makeOpCard(
              "A⁻¹ (Inverse)",
              fmtHex(inv),
              `${fmtHex(a)} ⊗ ${fmtHex(inv)} = ${fmtHex(galMul(a, inv))}`
            );
          })(),
      b === 0
        ? makeOpCard("A ⊘ B (GF Div)", "undef", "Cannot divide by 0x00")
        : (() => {
            const q = galDiv(a, b);
            return makeOpCard(
              "A ⊘ B (GF Div)",
              fmtHex(q),
              `${fmtHex(q)} ⊗ ${fmtHex(b)} = ${fmtHex(galMul(q, b))}`
            );
          })()
    );

    stepsBody.innerHTML = "";
    for (const step of steps) {
      const tr = document.createElement("tr");
      if (step.bBit === 1) tr.classList.add("is-active");
      if (step.overflowed) tr.classList.add("is-reduce");

      const tdBit = document.createElement("td");
      tdBit.textContent = `i=${step.bit}`;

      const tdBBit = document.createElement("td");
      tdBBit.textContent = step.bBit === 1 ? "1 (XOR in)" : "0 (skip)";

      const tdTerm = document.createElement("td");
      tdTerm.textContent = `${fmtHex(step.termA)} (${step.termA.toString(2).padStart(8, "0")})`;

      const tdAcc = document.createElement("td");
      tdAcc.textContent =
        step.bBit === 1
          ? `${fmtHex(step.accBefore)} ⊕ ${fmtHex(step.termA)} = ${fmtHex(step.accAfter)}`
          : `${fmtHex(step.accAfter)}`;

      const tdNext = document.createElement("td");
      tdNext.textContent = step.overflowed
        ? `overflow → ${fmtHex(step.nextA)} (⊕ 0x1d)`
        : `shift ←1 → ${fmtHex(step.nextA)}`;

      tr.append(tdBit, tdBBit, tdTerm, tdAcc, tdNext);
      stepsBody.append(tr);
    }
  };

  const bindPair = (numEl, rangeEl) => {
    numEl.addEventListener("input", () => {
      rangeEl.value = String(clampByte(numEl.value));
      render();
    });
    rangeEl.addEventListener("input", () => {
      numEl.value = rangeEl.value;
      render();
    });
  };

  bindPair(aNum, aRange);
  bindPair(bNum, bRange);

  for (const btn of presetBtns) {
    btn.addEventListener("click", () => {
      const [a, b] = btn.dataset.gfPreset.split(",");
      aRange.value = a;
      bRange.value = b;
      render();
    });
  }

  if (randomBtn) {
    randomBtn.addEventListener("click", () => {
      aRange.value = String(Math.floor(Math.random() * 255) + 1);
      bRange.value = String(Math.floor(Math.random() * 255) + 1);
      render();
    });
  }

  render();
}

/* -------------------------------------------------------------------------- */
/* Chapter 4: Systematic Matrix (4, 2) Kill-and-Reconstruct                   */
/* -------------------------------------------------------------------------- */

function initMatrixLab() {
  const wordInput = document.getElementById("matrix-word");
  const rowsEl = document.getElementById("matrix-rows");
  const statusEl = document.getElementById("matrix-status");
  const detailEl = document.getElementById("matrix-recovery-detail");
  const survivingTag = document.getElementById("matrix-surviving-tag");
  const wordPresets = Array.from(document.querySelectorAll("[data-matrix-word]"));
  const killD1D2 = document.getElementById("matrix-kill-d1d2");
  const killD0P0 = document.getElementById("matrix-kill-d0p0");
  const kill3 = document.getElementById("matrix-kill-3");
  const resetBtn = document.getElementById("matrix-reset");

  if (!wordInput || !rowsEl || !statusEl || !detailEl) return;

  const K = 4;
  const M = 2;
  const N = 6;
  const LABELS = ["D0", "D1", "D2", "D3", "P0", "P1"];
  const decoder = new TextDecoder();
  let erased = new Set();

  const getWordBytes = () => {
    const raw = (wordInput.value || "").padEnd(4, " ").slice(0, 4);
    const out = new Uint8Array(4);
    for (let i = 0; i < 4; i += 1) {
      out[i] = raw.charCodeAt(i) & 0xff;
    }
    return out;
  };

  const render = () => {
    const data = getWordBytes();
    const enc = encode(data, K, M);

    rowsEl.innerHTML = "";
    for (let r = 0; r < N; r += 1) {
      const isParity = r >= K;
      const isErased = erased.has(r);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "matrix-row-btn";
      if (isParity) btn.classList.add("is-parity");
      if (isErased) btn.classList.add("is-erased");
      btn.setAttribute("aria-pressed", String(isErased));
      btn.setAttribute(
        "aria-label",
        `Row ${LABELS[r]} shard ${fmtHex(enc.shards[r][0])} — ${
          isErased ? "erased" : "online"
        }. Click to toggle.`
      );

      const tag = document.createElement("span");
      tag.className = "m-row-tag";
      tag.textContent = LABELS[r];
      btn.append(tag);

      for (let c = 0; c < K; c += 1) {
        const val = enc.matrix[r][c];
        const cell = document.createElement("span");
        cell.className = "m-cell tabular";
        if (!isParity && val === 1) cell.classList.add("is-one");
        else if (!isParity && val === 0) cell.classList.add("is-zero");
        cell.textContent = fmtHex(val).slice(2);
        btn.append(cell);
      }

      const out = document.createElement("span");
      out.className = "m-shard-out tabular";
      out.textContent = isErased
        ? "LOST"
        : `${fmtHex(enc.shards[r][0])} ${
            enc.shards[r][0] >= 32 && enc.shards[r][0] <= 126
              ? `'${String.fromCharCode(enc.shards[r][0])}'`
              : ""
          }`;
      btn.append(out);

      btn.addEventListener("click", () => {
        if (erased.has(r)) erased.delete(r);
        else erased.add(r);
        render();
      });
      rowsEl.append(btn);
    }

    const avail = enc.shards.map((s, i) => (erased.has(i) ? null : s.slice()));
    const survivingCount = N - erased.size;
    if (survivingTag) survivingTag.textContent = `Surviving: ${survivingCount} / ${N}`;

    statusEl.className = "status-banner";
    statusEl.innerHTML = "";
    detailEl.innerHTML = "";

    const title = document.createElement("strong");
    const desc = document.createElement("span");

    if (erased.size === 0) {
      title.textContent = "All 6 shards online · Zero decoding needed";
      desc.textContent =
        "Because the top 4×4 block is Identity (I₄), D0–D3 already contain the exact plaintext bytes.";
      statusEl.append(title, desc);

      const recGrid = document.createElement("div");
      recGrid.className = "recovered-bytes";
      for (let i = 0; i < K; i += 1) {
        const card = document.createElement("div");
        card.className = "rec-byte-card";
        card.textContent = `${fmtHex(data[i])}`;
        const sub = document.createElement("span");
        sub.textContent = `${LABELS[i]} ${fmtAscii(data[i])}`;
        card.append(sub);
        recGrid.append(card);
      }
      detailEl.append(recGrid);
    } else if (survivingCount >= K) {
      const rec = reconstruct(avail, K, M, data.length);
      const exact = rec.data.every((v, i) => v === data[i]);
      statusEl.classList.add(exact ? "is-degraded" : "is-lost");
      title.textContent = `Recovered via 4×4 matrix inversion (${erased.size} erased)`;
      desc.textContent = `Used surviving rows [${rec.survivingIndices
        .map((i) => LABELS[i])
        .join(", ")}]. Rebuilt "${decoder.decode(rec.data)}" — exact byte match!`;
      statusEl.append(title, desc);

      const invTitle = document.createElement("div");
      invTitle.className = "matrix-panel-title";
      invTitle.textContent = "Inverted Surviving Submatrix (G')⁻¹ over GF(2⁸)";

      const invGrid = document.createElement("div");
      invGrid.className = "inv-matrix-grid tabular";
      for (let r = 0; r < K; r += 1) {
        for (let c = 0; c < K; c += 1) {
          const cell = document.createElement("div");
          cell.className = "inv-cell";
          cell.textContent = fmtHex(rec.invSubMatrix[r][c]);
          invGrid.append(cell);
        }
      }

      const recTitle = document.createElement("div");
      recTitle.className = "matrix-panel-title";
      recTitle.textContent = "Recovered Data Vector = (G')⁻¹ · S'";

      const recGrid = document.createElement("div");
      recGrid.className = "recovered-bytes";
      for (let i = 0; i < K; i += 1) {
        const card = document.createElement("div");
        card.className = "rec-byte-card";
        card.textContent = fmtHex(rec.data[i]);
        const sub = document.createElement("span");
        sub.textContent = `${LABELS[i]} ${fmtAscii(rec.data[i])}`;
        card.append(sub);
        recGrid.append(card);
      }
      detailEl.append(invTitle, invGrid, recTitle, recGrid);
    } else {
      statusEl.classList.add("is-lost");
      title.textContent = `Unrecoverable (${survivingCount} survive < 4 required)`;
      desc.textContent = `You erased ${erased.size} rows. A 4-unknown system needs at least 4 surviving linearly independent rows to form an invertible 4×4 matrix.`;
      statusEl.append(title, desc);
    }
  };

  wordInput.addEventListener("input", render);
  for (const btn of wordPresets) {
    btn.addEventListener("click", () => {
      wordInput.value = btn.dataset.matrixWord;
      render();
    });
  }
  if (killD1D2) {
    killD1D2.addEventListener("click", () => {
      erased = new Set([1, 2]);
      render();
    });
  }
  if (killD0P0) {
    killD0P0.addEventListener("click", () => {
      erased = new Set([0, 4]);
      render();
    });
  }
  if (kill3) {
    kill3.addEventListener("click", () => {
      erased = new Set([0, 2, 5]);
      render();
    });
  }
  if (resetBtn) {
    resetBtn.addEventListener("click", () => {
      erased = new Set();
      render();
    });
  }

  render();
}

/* -------------------------------------------------------------------------- */
/* Chapter 5: Silent Bit-Rot vs. Per-Shard SHA-256                            */
/* -------------------------------------------------------------------------- */

function initBitRotDemo() {
  const flipBtn = document.getElementById("bitrot-flip-btn");
  const shaBtn = document.getElementById("bitrot-sha-btn");
  const resetBtn = document.getElementById("bitrot-reset-btn");
  const shardsEl = document.getElementById("bitrot-shards");
  const statusEl = document.getElementById("bitrot-status");
  const outputEl = document.getElementById("bitrot-output");

  if (!flipBtn || !shaBtn || !shardsEl || !statusEl || !outputEl) return;

  const PAYLOAD = "VERIFY DATA!";
  const encoder = new TextEncoder();
  const origBytes = encoder.encode(PAYLOAD);
  const enc = encode(origBytes, 4, 2);
  const manifestHashes = enc.shards.map((s) => sha256Hex(s));
  const LABELS = ["D0", "D1", "D2", "D3", "P0", "P1"];

  let bitFlip = false;
  let shaOn = false;

  const formatShardText = (u8) =>
    Array.from(u8)
      .map((b) => (b >= 32 && b <= 126 ? String.fromCharCode(b) : `·`))
      .join("");

  const render = () => {
    flipBtn.setAttribute("aria-pressed", String(bitFlip));
    flipBtn.textContent = `Flip 1 Bit in Shard D1: ${bitFlip ? "ON" : "OFF"}`;
    shaBtn.setAttribute("aria-pressed", String(shaOn));
    shaBtn.textContent = `SHA-256 Verification: ${shaOn ? "ON" : "OFF"}`;

    // D2 starts offline; D1 may have 1 bit flipped (byte 1 ^= 0x10: 'F' -> 'V').
    const diskShards = enc.shards.map((s, idx) => {
      if (idx === 2) return null;
      const copy = s.slice();
      if (idx === 1 && bitFlip) copy[1] ^= 0x10;
      return copy;
    });

    const verifiedShards = diskShards.map((s, idx) => {
      if (s === null) return { data: null, state: "offline", hash: null };
      const hash = sha256Hex(s);
      const match = hash === manifestHashes[idx];
      if (!match && shaOn) {
        return { data: null, state: "rejected", hash };
      }
      if (!match && !shaOn) {
        return { data: s, state: "corrupt", hash };
      }
      return { data: s, state: "ok", hash };
    });

    shardsEl.innerHTML = "";
    verifiedShards.forEach((info, idx) => {
      const card = document.createElement("div");
      card.className = "bitrot-shard";
      if (idx >= 4) card.classList.add("is-parity");
      if (info.state === "offline") card.classList.add("is-offline");
      if (info.state === "corrupt") card.classList.add("is-corrupt");
      if (info.state === "rejected") card.classList.add("is-rejected");

      const top = document.createElement("div");
      top.className = "bitrot-shard-top";
      const lbl = document.createElement("strong");
      lbl.className = "mono";
      lbl.textContent = LABELS[idx];
      const badge = document.createElement("span");
      badge.className = "badge";
      if (info.state === "offline") {
        badge.classList.add("badge-danger");
        badge.textContent = "Offline";
      } else if (info.state === "corrupt") {
        badge.classList.add("badge-warn");
        badge.textContent = "Silent bit-rot!";
      } else if (info.state === "rejected") {
        badge.classList.add("badge-danger");
        badge.textContent = "Hash mismatch → erased";
      } else {
        badge.classList.add("badge-ok");
        badge.textContent = "OK";
      }
      top.append(lbl, badge);

      const bytesLine = document.createElement("div");
      bytesLine.className = "bitrot-bytes tabular";
      if (info.state === "offline") {
        bytesLine.textContent = "MISSING";
      } else {
        const s = diskShards[idx];
        const hex = Array.from(s)
          .map((b) => b.toString(16).toUpperCase().padStart(2, "0"))
          .join(" ");
        bytesLine.textContent =
          idx < 4 ? `"${formatShardText(s)}"  [${hex}]` : `[${hex}]`;
      }

      const hashLine = document.createElement("div");
      hashLine.className = "bitrot-hash";
      if (info.state === "offline") {
        hashLine.textContent = `exp: ${shortHash(manifestHashes[idx], 10)}…`;
      } else if (info.state === "rejected") {
        hashLine.classList.add("is-mismatch");
        hashLine.textContent = `got ${shortHash(info.hash, 10)} ≠ ${shortHash(
          manifestHashes[idx],
          10
        )}`;
      } else {
        hashLine.textContent = shaOn
          ? `sha256: ${shortHash(info.hash, 12)} ✓`
          : `sha256: unchecked`;
      }

      card.append(top, bytesLine, hashLine);
      shardsEl.append(card);
    });

    const recInput = verifiedShards.map((v) => v.data);
    const rec = reconstruct(recInput, 4, 2, origBytes.length);
    const exactMatch = rec.data.every((b, i) => b === origBytes[i]);
    const recStr = formatShardText(rec.data);

    statusEl.className = "status-banner";
    statusEl.innerHTML = "";
    const title = document.createElement("strong");
    const desc = document.createElement("span");

    if (exactMatch && !bitFlip) {
      title.textContent = "Healthy recovery · D2 rebuilt from parity";
      desc.textContent = `Used [${rec.survivingIndices
        .map((i) => LABELS[i])
        .join(", ")}]. Now click "Flip 1 Bit in Shard D1" to inject silent corruption.`;
    } else if (!exactMatch) {
      statusEl.classList.add("is-lost");
      title.textContent = "Corrupted reconstruction! Silent bit-rot poisoned recovery";
      desc.textContent = `Without SHA-256, the decoder trusted corrupted D1 ("IVY") as valid — spreading garbage into rebuilt D2 too! Toggle SHA-256 ON to isolate and fix it.`;
    } else {
      title.textContent = "Corruption isolated & recovered · Exact byte match!";
      desc.textContent = `SHA-256 caught D1's mismatch, converted it into a known erasure alongside D2, and rebuilt exact data from [${rec.survivingIndices
        .map((i) => LABELS[i])
        .join(", ")}].`;
    }
    statusEl.append(title, desc);

    outputEl.innerHTML = "";
    const origBox = document.createElement("div");
    origBox.className = "compare-string-box";
    const origLbl = document.createElement("span");
    origLbl.className = "compare-string-label";
    origLbl.textContent = "Original Payload (12 B)";
    const origVal = document.createElement("span");
    origVal.className = "compare-string-val";
    origVal.textContent = PAYLOAD;
    origBox.append(origLbl, origVal);

    const recBox = document.createElement("div");
    recBox.className = `compare-string-box ${exactMatch ? "is-ok" : "is-bad"}`;
    const recLbl = document.createElement("span");
    recLbl.className = "compare-string-label";
    recLbl.textContent = exactMatch
      ? "Reconstructed Output · Exact Match"
      : "Reconstructed Output · Corrupted!";
    const recVal = document.createElement("span");
    recVal.className = "compare-string-val";
    recVal.textContent = recStr;
    recBox.append(recLbl, recVal);

    outputEl.append(origBox, recBox);
  };

  flipBtn.addEventListener("click", () => {
    bitFlip = !bitFlip;
    render();
  });
  shaBtn.addEventListener("click", () => {
    shaOn = !shaOn;
    render();
  });
  if (resetBtn) {
    resetBtn.addEventListener("click", () => {
      bitFlip = false;
      shaOn = false;
      render();
    });
  }

  render();
}

/* -------------------------------------------------------------------------- */
/* Boot                                                                       */
/* -------------------------------------------------------------------------- */

initScrollTracking();
initTrilemmaComparator();
initRaidSimulator();
initXorLab();
initPolynomialViz();
initKmCalculator();
initGfPlayground();
initMatrixLab();
initBitRotDemo();
