# RAID & Reed-Solomon — Interactive Visual Showcase

A standalone, zero-build interactive web showcase that makes RAID, parity, Galois Field arithmetic, and Reed-Solomon erasure coding intuitive for conference audiences ranging from fresh undergraduates and non-CS visitors to software engineers and CSE lecturers.

## Run Locally

Because this site uses native ES modules (`<script type="module">`), serve it over HTTP rather than opening `index.html` via `file://`:

```bash
python3 -m http.server 8080
```

Then open [http://127.0.0.1:8080/](http://127.0.0.1:8080/).

## Status & Structure

**Implemented (Milestone 1 — Visual Style Prototype):**

```text
.
├── .gitignore
├── README.md
├── AGENTS.md           # Authoritative contributor & AI agent guide
├── CLAUDE.md           # Companion guide referencing AGENTS.md
├── index.html          # Hero, Chapter 0 (Storage Trilemma), Chapter 1 (RAID & Options), roadmap
├── css/
│   ├── tokens.css      # Light (default) & Dark semantic design tokens and offline font stacks
│   ├── base.css        # Reset, typography, sticky header, progress bar, badges, deep-dive drawers
│   └── explainer.css   # Hero visual, TOC strip, chapter layouts, comparator, RAID & XOR widgets
└── js/
    ├── theme.js        # Light/Dark toggle (localStorage) + master Deep Dives toggle
    └── explainer.js    # Scroll progress, TOC observer, Trilemma comparator, RAID bay, XOR lab
```

**Planned Next Milestones:**

- **Chapters 2–6** in `index.html`: Reed-Solomon `(k, m)` polynomial intuition, Galois Field `GF(2^8)` (`0x11d`) byte calculator, systematic Vandermonde matrix kill-and-reconstruct widget, silent bit-rot & SHA-256 trade-offs, and real-world uses + modular `#project-bridge` slot.
- **`lab.html`**: Mobile-first 5-step guided interactive sandbox (text & 16×16 pixel-art payloads).
- **`js/gf256.js`, `js/rs.js`, `js/sha256.js` + parity tests**: Pure-JS Reed-Solomon matching `github.com/klauspost/reedsolomon v1.15.0` byte-for-byte.

## Design & Technical Highlights

- **Zero-build & offline-safe:** Plain HTML, CSS, and vanilla ES modules with no npm, bundler, or external CDN fonts/scripts so it works reliably on conference Wi-Fi or local hotspots.
- **Technical-editorial aesthetic:** Clean hairline borders, subtle architectural grids, high-contrast colorblind-safe semantic colors (**Cobalt** data, **Violet** parity, **Emerald** healthy/live, **Crimson** failed/ambiguous, **Amber** warning). No comic panels or speech bubbles.
- **Light + Dark themes:** Archival-paper Light default for bright rooms and phones, plus a 1-click Dark slate toggle persisted in `localStorage` (`rs-viz-theme`) for projectors.
- **Dual-audience layering:** Plain-English visual intuition and live widgets up front; formal engineering math inside collapsible `Under the Hood` drawers synchronized by the header **Deep Dives** toggle.
- **Mathematical target:** Upcoming live codec modules will implement `GF(2^8)` with primitive polynomial `0x11d` (x^8 + x^4 + x^3 + x^2 + 1, generator `2`) and systematic Vandermonde matrix `G = V · V_top^-1` matching `github.com/klauspost/reedsolomon v1.15.0` byte-for-byte, paired with pure-JS SHA-256 (works even on plain `http://` LAN IPs where `crypto.subtle` is unavailable).
