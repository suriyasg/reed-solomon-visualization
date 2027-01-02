# AGENTS.md — Contributor & AI Agent Guide

Authoritative engineering and design manual for the **RAID & Reed-Solomon Interactive Visual Showcase**.

---

## 1. Purpose & Standalone Scope

This repository hosts a **standalone** conference showcase explaining RAID, parity, erasure coding options, and Reed-Solomon coding to audiences ranging from fresh undergraduates and non-CS visitors to software engineers and CSE lecturers.

- Chapters 0–6 and the interactive lab must stay **100% standalone** RAID & erasure coding education.
- Any link or tie-in to an external project belongs strictly inside the modular closing placeholder section (`#project-bridge`) once finalized.

---

## 2. Non-Negotiable Invariants

1. **Zero-Build Static Architecture & Offline Safety**
   - Plain HTML5, CSS3, and native vanilla ES modules (`<script type="module">`).
   - Do **not** introduce npm, bundlers, frameworks, or external CDN links (fonts, icons, stylesheets, or scripts). Everything must run offline on a conference laptop or local hotspot.

2. **Non-Comic Technical-Editorial Aesthetic**
   - Crisp `1px` borders, subtle architectural grid backgrounds, restrained shadows, and high-contrast colorblind-safe semantic tokens defined in `css/tokens.css`.
   - No comic-book fonts, speech bubbles, tilted ribbons, or halftone art.

3. **Light Default + 1-Click Dark Theme**
   - Archival-paper Light mode is the default; Dark slate mode activates via `[data-theme="dark"]` on `<html>`.
   - Persist preference under `localStorage` key `rs-viz-theme`, guarded with `try/catch` and an inline anti-FOUC `<script>` in `<head>`.

4. **Dual-Audience Progressive Depth**
   - Lead every chapter with plain-English intuition, clean structure, and a `LIVE · IN YOUR BROWSER` interactive widget.
   - Place formal math, derivations, and systems engineering caveats inside `<details class="deep-dive">` drawers synced with the sticky header **Deep Dives** master toggle (`js/theme.js`).

5. **Exact Mathematical Fidelity (Upcoming Codec Modules)**
   - `js/gf256.js`: `GF(2^8)` arithmetic with primitive polynomial `0x11d` (`x^8 + x^4 + x^3 + x^2 + 1`, generator `2`), `0^0 = 1`.
   - `js/rs.js`: Systematic Vandermonde encoding matrix matching `github.com/klauspost/reedsolomon v1.15.0` byte-for-byte: raw Vandermonde `V[r][c] = galExp(r, c)`, multiplied by `V_top^-1` so the top `k × k` block is the identity matrix.
   - `js/sha256.js`: Pure-JS SHA-256 implementation. Never rely exclusively on `window.crypto.subtle`, because browsers disable SubtleCrypto on plain `http://` LAN IPs (common during conference demos).

6. **Responsive & Accessible Ergonomics**
   - Support `390px` mobile viewports through `1440px+` projector screens with **zero page-level horizontal overflow** (`document.documentElement.scrollWidth <= window.innerWidth`).
   - Keep interactive buttons, tabs, and drive cards touch-friendly (`min-height: 44px` where practical; compact bit cells on narrow viewports still cleanly clickable).
   - Provide `aria-label` / `aria-pressed` / `aria-live="polite"` feedback on interactive controls and status banners, and respect `prefers-reduced-motion`.

---

## 3. File Ownership Map

| Path | Responsibility | Status |
| :--- | :--- | :--- |
| `index.html` | Main scrolling explainer (Hero, TOC, Chapters 0–6, modular `#project-bridge`) | Complete |
| `css/tokens.css` | Light & Dark CSS custom properties, typography stacks, spacing, radii | Complete |
| `css/base.css` | Reset, prose hierarchy, sticky header, `#read-progress`, buttons, badges, `.deep-dive`, footer | Complete |
| `css/explainer.css` | Hero card, TOC strip, chapter layouts, Ch 0–6 widgets, comparison table, `#project-bridge` | Complete |
| `js/theme.js` | Light/Dark theme persistence + synchronized `Deep Dives` master toggle | Complete |
| `js/explainer.js` | Scroll progress, `IntersectionObserver` TOC highlighting, Ch 0–5 live interactive widgets | Complete |
| `lab.html`, `css/lab.css`, `js/lab.js` | Mobile-first 5-step guided interactive sandbox (text & 16×16 pixel-art payloads) | Complete |
| `js/gf256.js`, `js/rs.js`, `js/sha256.js`, `js/payloads.js` | Real `GF(2^8)` (`0x11d`) RS codec, pure-JS SHA-256, pixel-art/text payloads & canvas renderers | Complete |
| `latex/main.tex` | Companion worked math notes (`GF(2^3)` & `GF(2^8)` matrix derivations), compiled to `docs/rs-math-notes.pdf` in CI | Complete |
| `.github/workflows/pages.yml` | GitHub Actions workflow: parity check, LaTeX compile, stage `_site/`, deploy GitHub Pages | Complete |
| `tests/verify_parity.mjs`, `tests/go_parity_check.sh` | Automated math checks & byte-exact cross-check against `klauspost/reedsolomon v1.15.0` | Complete |

---

## 4. Coding Conventions & Local Verification

- Use modern vanilla ES modules (`export` / `import`), strict scoping, semantic HTML5, and CSS custom properties from `css/tokens.css` (avoid hardcoded hex values in component stylesheets).
- Quote paths in shell commands — the project directory contains spaces.
- Local preview & parity checks:

```bash
python3 -m http.server 8080
node tests/verify_parity.mjs
bash tests/go_parity_check.sh
```

- When verifying UI changes, check both **desktop (`1280×800`)** and **mobile (`390×844`)** viewports in **Light** and **Dark** themes, with zero console errors and zero horizontal overflow.
