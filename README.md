# Captured Pieces for Lichess

<p align="center">
  <img src="docs/hero.png" alt="Captured Pieces for Lichess — every captured piece, in order" width="860">
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-green" alt="MIT License"></a>
  <img src="https://img.shields.io/badge/platform-Edge%20%7C%20Chrome%20(Chromium)-0078D6" alt="Microsoft Edge and Chrome">
  <img src="https://img.shields.io/badge/permissions-storage%20only-2ea44f" alt="Storage permission only">
  <img src="https://img.shields.io/badge/version-1.4.5-ffc247" alt="Version 1.4.5">
</p>

**Every captured piece, in order.** A lightweight, open-source browser extension for **Microsoft Edge, Google Chrome and other Chromium browsers** that adds a compact captured-pieces tray to [lichess.org](https://lichess.org).

- **Chronological rows** for both sides — oldest → newest, left → right.
- **Red dot on the latest capture**, across the whole game.
- **Gold / red material lead**: unmatched pieces get a clean piece-shaped outline and tint when you or your opponent is ahead.
- **Compact by default**, expandable to a full panel with labels, legend and inline settings.
- **Matches your board**: follows the Lichess dark/light theme, piece set, board flip and interface language.
- **Free, private and tiny**: no tracking, no analytics, no network requests of its own, only the `storage` permission.

It works even when Lichess's native “Material difference” display is disabled. This is an unofficial community project, not affiliated with or endorsed by Lichess.

<p>
  <img src="docs/screenshots/game-focus.png" width="540" alt="Default Match Lichess compact tray on a dark-theme Lichess game">
  <img src="docs/screenshots/game-classic.png" width="540" alt="Classic color scheme on the same game">
</p>

## What you get

### Every capture, in order

Both rows list captures in **chronological order** (oldest → newest by default), with the **game's overall latest capture** marked by a red dot with a white ring. Hovering a captured piece highlights the square where it was captured, the piece that captured it (on the board or in the tray), and the capturing move in the move list. Clicking it shows the concise annotation **“Captured by [piece] at turn #N on [square]”**. Hover highlights default to **purple** and can be switched to red, blue or green.

### Material lead you can read at a glance

Unmatched pieces receive a **constant-thickness outline that follows the piece silhouette** plus a light tint, from the perspective of the side at the bottom of the board:

| Who leads? | Outline + tint | Badge |
| --- | --- | --- |
| **You** lead | **Gold** `#ffc247` | Gold `+N` |
| **Opponent** leads | **Red-orange** `#ff6b3d` | Red-orange `+N` |
| Material level, unmatched pieces remain | **Steel blue** `#b7cde4` | Neutral `=` / “Material even” |

Flip the board and the gold / red-orange perspective swaps immediately. Piece values use the standard scale: pawn 1, knight/bishop 3, rook 5, queen 9.

### Compact and full modes

- **Compact (default):** two slim rows in a ~73px-tall card, no header or labels. The score badge sits at the right edge of the leading row; the settings gear and unfold chevron sit outside the card so they never crowd it.
- **Full:** header, row labels, score pill, legend, settings gear and collapse button.
- **Auto-width** (on by default) shrinks the tray to the widest captured line; turn it off for full column width.
- **Row alignment** is independent of capture order (left by default, switchable to right).

### Make it yours

| Feature | Details |
| --- | --- |
| **Color scheme** | **Match Lichess** (default, follows dark/light theme with flat Lichess greys) or **Classic** (original colorful dark tray). |
| **Captures under player names** | Place trays under the left and/or right player names instead of the side column, or in both places. |
| **Schematic piece icons** | Optional two-tone figurines matching Lichess move-history shapes. |
| **Profile Elo** | Optionally append your rating to the signed-in profile name in the top bar: **None**, **Recent**, or any Elo-rated Lichess mode. |
| **Piece order** | Chronological, or Chess.com-style grouping by type. |
| **Dim matched captures** | A draggable slider dims matched pieces while keeping surplus pieces and the latest capture fully visible. |
| **Nickname score badge** | Independent **Hidden** / **Minimalist** / **Gold / red** style for nickname trays. |
| **More** | Highlight color, compact row color dots, row score badges, legend toggle, native material marker hiding, and 20 Lichess interface languages. |

<p>
  <img src="docs/screenshots/game-schematic.png" width="400" alt="Schematic figurines in the tray">
  <img src="docs/screenshots/nicknames.png" width="400" alt="Captures under player names with colored score badge">
  <img src="docs/screenshots/elo-profile.png" width="400" alt="Profile Elo setting and top-bar rating">
  <img src="docs/screenshots/mobile.png" width="200" alt="Compact tray in a narrow mobile layout">
</p>

### On every Lichess page

| Page | Placement | Notes |
| --- | --- | --- |
| Live / correspondence games | Right side column, where Lichess shows material | Updates after every move; replaces native markers by default. |
| Lichess TV | Right side column | Follows the live TV game and board orientation. |
| Analysis, replays, studies | Above the move list | Updates as you step through the game. |
| Puzzles | Above the puzzle move history | Includes material missing from the starting set before the puzzle. |
| Narrow / mobile portrait layouts | Above the board | Keeps the tray usable on small screens. |

**Standard chess only.** Variants such as Chess960, Crazyhouse, Atomic, Horde, Antichess, Three-Check and Racing Kings are left untouched, and the native Lichess display is not hidden on those boards.

## Screenshots

<p>
  <img src="docs/screenshots/game.png" width="400" alt="Compact tray above the move list on a finished game">
  <img src="docs/screenshots/game-full.png" width="400" alt="Expanded full panel on the same game">
  <img src="docs/screenshots/lichess-dark.png" width="400" alt="Match Lichess compact tray in dark theme">
  <img src="docs/screenshots/lichess-light.png" width="400" alt="Match Lichess compact tray in light theme">
  <img src="docs/screenshots/tv.png" width="400" alt="Compact tray on Lichess TV">
  <img src="docs/screenshots/puzzle.png" width="400" alt="Compact tray on a Lichess puzzle">
  <img src="docs/screenshots/popup.png" width="300" alt="Extension popup with live preview and settings">
  <img src="docs/screenshots/popup-full.png" width="300" alt="Popup showing the full-mode preview">
</p>

More close-ups and scheme examples live in [docs/screenshots](docs/screenshots/), including Classic mode, full panel, enemy-lead colors, promotion captures and hover details.

## Install

### Store status

- **Microsoft Edge Add-ons:** listing pending certification.
- **Google Chrome Web Store:** listing being prepared.
- Until the store listings are live, install the GitHub release ZIP as an unpacked extension below.

### GitHub release ZIP (Microsoft Edge / Google Chrome)

1. Download [`captured-pieces-for-lichess-v1.4.5.zip`](https://github.com/Makeshift-Monkey/Captured-Pieces-for-Lichess/releases/download/v1.4.5/captured-pieces-for-lichess-v1.4.5.zip) from [Releases](https://github.com/Makeshift-Monkey/Captured-Pieces-for-Lichess/releases) and extract it to a folder you can keep.
2. Open your browser's extension page:
   - **Microsoft Edge:** `edge://extensions`
   - **Google Chrome:** `chrome://extensions`
   - **Vivaldi:** `vivaldi://extensions`
3. Turn on **Developer mode**.
4. Click **Load unpacked** and select the extracted folder that contains `manifest.json`.
5. Refresh a standard Lichess page and pin **Captured Pieces for Lichess** from the extensions/toolbar menu.

The extension is Manifest V3 and needs Chromium 111 or newer. After changing files, click **Reload** on its extension card and refresh Lichess. Removing the extension does not modify any Lichess settings.

## Using the tray

- Click the **gear** to open/close the inline settings drawer. In compact mode the outer **chevron** only expands the full panel; the full header's chevron collapses it back.
- When the side-column tray is disabled and captures live under player names, the settings gear remains as the trigger.
- Click the toolbar icon to open the popup with a live preview; every change applies immediately to open Lichess tabs. **Reset to defaults** restores the settings below.

### Settings reference

| Setting | Default | What it does |
| --- | --- | --- |
| **Enabled** | On | Master switch. Off removes the tray and restores native Lichess material markers. |
| **Hide Lichess material markers** | On | Hides the native abbreviated material display while the tray is active. |
| **Elo mode** | None | Appends your Lichess rating to the top-bar profile name using Recent or a specific rating pool. |
| **Newest capture on the right** | On | On: oldest → newest, left → right. Off: newest → oldest. |
| **Align captured pieces left** | On | Aligns captured strips left independently of capture order; off aligns them right. |
| **Auto-width panel** | On | Shrinks to the widest captured line; off stretches to full column width. |
| **Color scheme** | Match Lichess | **Match Lichess** follows dark/light theme with flat Lichess greys; **Classic** uses the colorful dark tray. |
| **Highlight color** | Purple | Hover outline, captured square, capturer glow and move tint: Purple, Red, Blue or Green. |
| **Highlight material lead** | On | Draws the gold / red-orange / steel-blue surplus outline and tint. |
| **Dim matched captures** | Off | Enables the half-row visibility slider for matched pieces; surplus pieces and the latest capture stay visible. |
| **Score badge under names** | Minimalist | Hidden, Minimalist, or Gold / red score badge for nickname trays. |
| **Color dots left of rows** | Off | Shows compact-mode player-colour dots to the left of the rows. |
| **Match my Lichess piece set** | On | Uses the page's Lichess SVG pieces; off falls back to Unicode pieces. |
| **Schematic piece icons** | Off | Uses two-tone move-history-style figurines. |
| **Row score badges** | On | Full-mode only: colored badge on the leading row. |
| **Show legend** | On | Full-mode only: outline and red-dot legend under the rows. |

## How it works

The extension deliberately avoids Lichess's native material display and private APIs.

1. **Material totals** come from the board itself: `captured = initial + promotions in − promotions out − pieces on board`.
2. **Chronological order** comes from replaying the active SAN line in `src/logic.js` (pawns, en passant, castling, promotions, disambiguation, pinned pieces).
3. **Surplus highlighting** compares the two sides' captured counts per role; the most recent unmatched pieces receive the outline and tint.
4. **Perspective** comes from the board orientation class — the side at the bottom of the board is “you” — so flipping the board immediately swaps gold and red-orange.
5. **Outlines** use a hidden SVG filter with constant-radius multi-direction dilation (no blurred drop-shadow chain) and a CSS-masked gradient tint, so natural piece shading stays visible.
6. **Updates** use scoped CSS and targeted `MutationObserver`s on the board, move list, host and orientation wrapper, plus a lightweight safety reconciliation. If SAN replay fails after a future Lichess change, material counts and outlines still work and only chronological/red-dot markers are safely omitted.

### Permissions and privacy

- `storage` — sync settings and compact/full mode across tabs.
- Content script access to `https://lichess.org/*` only.
- No host permissions, no background worker, no remote code, no analytics, no third-party network requests.
- In **Elo mode**, the content script reads your public same-origin Lichess profile/rating endpoints; nothing is sent to the developer or any third party.
- Piece images are the current Lichess page's own images referenced through its CSS variables.
- See [PRIVACY.md](PRIVACY.md) for the store-ready privacy policy.

## Publishing and links

- [Landing page](https://makeshift-monkey.github.io/Captured-Pieces-for-Lichess/) · [Privacy policy](https://makeshift-monkey.github.io/Captured-Pieces-for-Lichess/privacy.html)
- [PUBLISHING.md](PUBLISHING.md) — license research, store submission steps, listing copy and generated store assets in `store/`.
- [PROMOTION.md](PROMOTION.md) — visibility, monetization and Lichess community launch notes.
- [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) — MIT code license and icon/artwork attribution.
- Store listing draft: [`store/listing.md`](store/listing.md).

## Known limits

- Built and verified against the current `lichess.org` DOM (December 2026). Lichess can change markup at any time; move-list replay degrades gracefully if its selectors change.
- Standard chess only; variants are left alone.
- A live game started from a custom FEN is not targeted (imported analysis with a PGN FEN is supported).
- On pages without a personal side (TV, analysis, puzzles), “your side” is the side at the bottom of the board.
- In puzzles, pieces missing from the starting set before the puzzle are included because they are genuinely absent from the chess set.
- Store publication is in progress.

## Development

Requirements: Node.js 20+ (developed on Node 24) and npm on Windows.

```powershell
npm install          # tooling only; runtime has no dependencies
npm test             # 52 unit tests (capture logic, rendering rules, settings, Elo, schematic icons, i18n)
npm run test:e2e     # real extension in Edge + fixture + real lichess.org checks + high-DPI screenshots
npm run pack         # builds dist/captured-pieces-for-lichess-v1.4.5.zip
node scripts/render-icons.mjs   # regenerates icons/*.png from icons/icon.svg
node scripts/make-assets.mjs    # regenerates docs/hero.png (neon-purple cutout) and store/*.png from docs/screenshots/
```

- **`npm test`** uses Node's built-in test runner (`tests/logic.test.js`, `tests/settings.test.js`, `tests/elo.test.js`, `tests/schematic.test.js`, `tests/i18n.test.js`).
- **`npm run test:e2e`** launches a visible Microsoft Edge window (Lichess bot protection blocks headless automation) and covers the popup, a deterministic Lichess-shaped fixture, settings sync, compact/full layout invariants, hover/click annotations, outline filters, red-dot placement, en passant and promotion capture scenarios, plus live TV, a finished game replay, the daily puzzle and the analysis board.
- **Screenshots** are written to `tests/artifacts/` at 2× device scale; curated copies live in `docs/screenshots/`. Use `LCP_E2E_BROWSER` to override the browser path. Edge is preferred because official Chrome builds may ignore Playwright's `--load-extension`.
- **Hero image:** `scripts/capture-hero-shot.mjs` regenerates the curated game/panel captures in `docs/screenshots/` and `scripts/hero-shot-meta.json`; `node scripts/make-assets.mjs` renders `docs/hero.png` using the neon-purple cutout by default. Use `HERO_STYLE=<glass|gold|purple|white|neon-gold|neon-purple> node scripts/make-assets.mjs` to preview another cutout style.
- **Real-site E2E** uses the public game `https://lichess.org/game/NquLeFCN/black`; update `GAME_ID` in `tests/e2e.mjs` if that game ever disappears.

### Release checklist

Keep the GitHub Release and GitHub Pages site (`docs/`, served from `main` → `/docs`) in sync:

1. Bump the version in `manifest.json`, `package.json`, `package-lock.json`, `store/listing.md`, README download strings and `docs/index.html`.
2. Run `npm test` and `npm run test:e2e`.
3. Copy curated high-DPI screenshots from `tests/artifacts/` into `docs/screenshots/`.
4. Run `node scripts/make-assets.mjs` to regenerate `docs/hero.png`, `docs/icon.png` and `store/*.png`.
5. Run `node scripts/pack.mjs` to build `dist/captured-pieces-for-lichess-v<version>.zip`.
6. Commit and push `main`, create/push the version tag, then publish the GitHub Release with the ZIP attached.
7. Verify the Pages URL and `gh release list` show the new version.

### Project structure

```text
manifest.json            Manifest V3 definition (storage only, no background worker)
popup.html               Toolbar popup with compact/full live previews
src/
  logic.js               Pure chess/capture logic, SAN replay, rows, advantage perspective
  elo.js                 Elo mode metadata, rating labels and profile storage helpers
  settings.js            Shared defaults + chrome.storage/localStorage adapter
  content.js             Page detection, DOM extraction, observers, tray, SVG filters
  content.css            Tray styling, piece outlines/tints, markers, host layouts, mobile
  popup.js / popup.css   Popup controls and styling
  schematic.js / i18n.js Schematic figurine paths and interface translations
icons/                   SVG source + rendered 16/32/48/128 PNGs
scripts/                 Icon renderer, asset/hero renderer, release packer
tests/                   Unit tests + Playwright/Edge end-to-end tests
docs/                    GitHub Pages landing page, privacy page, hero and screenshots
store/                   Store listing copy and generated Edge/Chrome assets
```

## Troubleshooting

- **Only two rows and a chevron:** that is compact mode. Click the chevron to unfold the full panel.
- **No tray on a page:** confirm the master switch is on, the board is standard chess, and refresh the tab after loading/reloading the extension.
- **Badge or outlines are red-orange:** the opponent leads from the bottom-of-board perspective. Flip the board to switch which side is “you”.
- **Steel-blue outline instead of gold:** material is level but unmatched pieces remain (for example rook versus bishop + two pawns).
- **Pieces show but no red dot:** SAN replay failed after a Lichess change; material counts and outlines still work. Check the console for `[Captured Pieces]` messages and update selectors in `content.js`.
- **Native Lichess material icons still show:** turn on **Hide Lichess material markers** in the popup.
- **Order feels backwards:** turn off **Newest capture on the right**.

## License

- **Code, tests, scripts and documentation:** [MIT](LICENSE) © 2026 Makeshift Monkey.
- **Icon artwork:** adapted from the Lichess default **cburnett** knight by Colin M.L. Burnett; released under CC BY-SA 3.0 or GPL-3.0-or-later (at your option). See [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
- **Trademark:** unofficial community project, not affiliated with or endorsed by Lichess. “Lichess” is used only to describe compatibility.
