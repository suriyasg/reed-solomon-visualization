# CLAUDE.md

Read [AGENTS.md](AGENTS.md) as the single source of truth for architecture, design invariants, math parity specifications, file ownership, and verification commands.

## Quick Guardrails Summary

- **Standalone scope:** Keep Chapters 0–6 and the lab purely about RAID & Reed-Solomon; external project links belong only in `#project-bridge`.
- **Zero-build & offline-safe:** Plain HTML, CSS, and vanilla ES modules only — no npm, frameworks, bundlers, or CDN assets.
- **Aesthetic:** Clean technical-editorial style (no comic style). Light archival-paper default + `[data-theme="dark"]` slate toggle (`localStorage` key `rs-viz-theme`).
- **Dual-audience UX:** Visual intuition and live browser widgets first; formal math and systems notes inside `<details class="deep-dive">` synced to the header **Deep Dives** toggle.
- **Math & crypto parity (upcoming modules):** `GF(2^8)` with polynomial `0x11d` (generator `2`), systematic Vandermonde `V[r][c] = galExp(r, c)` multiplied by `V_top^-1` matching `github.com/klauspost/reedsolomon v1.15.0` byte-for-byte, and pure-JS SHA-256 for LAN HTTP compatibility.
- **Responsive & accessible:** Verify `390×844` mobile and `1280×800` desktop in both themes with zero horizontal overflow and zero console errors.
