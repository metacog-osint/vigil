# Page timing

Measured 23 Dec 2026 on https://vigil.theintelligence.company with headless Chrome (Playwright, device scale
factor 2.5, 1280x800, cold context per load, 3 loads per route). A message-channel heartbeat sums main-thread
blocks over 50 ms. The app is a single-page build; routes are hash routes.

| Route | DOMContentLoaded (ms) | First contentful paint (ms) | Network idle (ms) | Main-thread blocking (ms) | Transfer |
|---|---|---|---|---|---|
| `/` | 2790 / 3139 / 2857 | 2400 / 1808 / 2516 | 4435-5481 | 32-203 | 439 KB |
| `/#/ransomware` | 2463-2684 | 1772-2028 | 3941-4253 | 100-136 | 439 KB |
| `/#/vulnerabilities` | 1878-3416 | 1524-2424 | 3861-5279 | 130-175 | 439 KB |

First paint lands at about 1.5-2.5 s and main-thread blocking stays under 0.2 s. Run from one residential
connection; treat the numbers as a baseline, not a guarantee.

## Keyboard focus

`src/index.css` sets a global `:focus-visible` outline (2 px, accent colour, 2 px offset). A few inputs
(for example `src/pages/AdvancedSearch.jsx`) set `focus:outline-none` and rely on a border or ring colour instead.
