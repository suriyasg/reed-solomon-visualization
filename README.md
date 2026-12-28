# RAID & Reed-Solomon — Interactive Visual Showcase

A standalone, zero-build interactive web showcase that makes RAID, parity, Galois Field arithmetic, and Reed-Solomon erasure coding intuitive for conference audiences ranging from fresh undergraduates and non-CS visitors to software engineers and CSE lecturers.

## Run Locally

Because this site uses native ES modules (`<script type="module">`), serve it over HTTP rather than opening `index.html` via `file://`:

```bash
python3 -m http.server 8080
```

- Visual Explainer (Chapters 0–6): [http://127.0.0.1:8080/](http://127.0.0.1:8080/)
- 2-Minute Guided Interactive Lab (5 steps): [http://127.0.0.1:8080/lab.html](http://127.0.0.1:8080/lab.html)

## Verify Math & Parity

```bash
# Node.js unit checks: GF(2^8) axioms, RS (4,2) 15-combo & (6,3) 84-combo recovery, pure-JS SHA-256
node tests/verify_parity.mjs

# Cross-check encoded shard bytes against github.com/klauspost/reedsolomon v1.15.0 (go-reed-solomon)
bash tests/go_parity_check.sh
```

## Directory Structure

```text
.
├── .gitignore
├── README.md
├── AGENTS.md                  # Authoritative contributor & AI agent guide
├── CLAUDE.md                  # Companion guide referencing AGENTS.md
├── index.html                 # Route 1: Guided visual explainer (Hero + Chapters 0–6)
├── lab.html                   # Route 2: Mobile-first 5-step interactive sandbox
├── css/
│   ├── tokens.css             # Light (default) & Dark semantic design tokens and offline font stacks
│   ├── base.css               # Reset, typography, sticky header, progress bar, badges, deep-dive drawers
│   ├── explainer.css          # Hero, TOC, Chapters 0–6 widgets, comparison table, #project-bridge
│   └── lab.css                # Mobile-first 5-step wizard, shard cards, pixel-art canvas, chaos UI
├── js/
│   ├── gf256.js               # GF(2^8) (poly 0x11d, generator 2): add/mul/div/inv/exp/trace
│   ├── rs.js                  # Systematic Vandermonde RS codec matching klauspost v1.15.0 byte-for-byte
│   ├── sha256.js              # Pure-JS FIPS 180-4 SHA-256 (works over plain LAN http://)
│   ├── payloads.js            # Built-in 16×16 pixel-art icons (256 B), text presets, canvas renderers
│   ├── theme.js               # Light/Dark toggle (localStorage) + master Deep Dives toggle
│   ├── explainer.js           # All interactive widgets & scroll/TOC tracking for index.html
│   └── lab.js                 # 5-step wizard controller for lab.html
└── tests/
    ├── verify_parity.mjs      # Node.js verification for GF(2^8), RS round-trips & SHA-256
    └── go_parity_check.sh     # Cross-checks js/rs.js shard bytes against klauspost/reedsolomon v1.15.0
```

## Highlights

- **Zero-build & offline-safe:** Plain HTML, CSS, and vanilla ES modules — no npm, bundler, or external CDN fonts/scripts.
- **Technical-editorial aesthetic:** Crisp hairline borders, subtle architectural grids, high-contrast colorblind-safe semantic colors (**Cobalt** data, **Violet** parity, **Emerald** healthy/verified, **Crimson** failed/corrupt, **Amber** warning). No comic panels or speech bubbles.
- **Light + Dark themes:** Archival-paper Light default for bright rooms and phones, plus a 1-click Dark slate toggle persisted in `localStorage` (`rs-viz-theme`) for projectors.
- **Dual-audience layering:** Visual intuition and live browser widgets up front; formal equations and systems engineering caveats inside collapsible `Under the Hood` drawers synchronized by the header **Deep Dives** toggle.
- **Exact codec fidelity:** `js/gf256.js` and `js/rs.js` match `github.com/klauspost/reedsolomon v1.15.0` (used by `go-reed-solomon`) byte-for-byte across all tested `(k, m)` configurations and payloads.
- **LAN-safe integrity checks:** Pure-JS `js/sha256.js` works identically over HTTPS, `localhost`, and plain `http://<LAN-IP>` conference hotspots where `window.crypto.subtle` is disabled.
- **Standalone scope:** Chapters 0–6 and `lab.html` are 100% standalone RAID & Reed-Solomon education; `#project-bridge` at the end of Chapter 6 provides a clean modular drop-in slot for any future project link.
