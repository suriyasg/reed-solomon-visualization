// Interactive controllers for index.html (Milestone 1: Progress, TOC, Ch 0, Ch 1)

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
/* Boot                                                                       */
/* -------------------------------------------------------------------------- */

initScrollTracking();
initTrilemmaComparator();
initRaidSimulator();
initXorLab();
