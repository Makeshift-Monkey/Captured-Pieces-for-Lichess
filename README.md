# Captured Pieces for Lichess

<p align="center">
  <img src="docs/hero.png" alt="Captured Pieces for Lichess — every captured piece, in order" width="860">
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-green" alt="MIT License"></a>
  <img src="https://img.shields.io/badge/platform-Edge%20%7C%20Chrome%20(Chromium)-0078D6" alt="Microsoft Edge and Chrome">
  <img src="https://img.shields.io/badge/permissions-storage%20only-2ea44f" alt="Storage permission only">
  <img src="https://img.shields.io/badge/store%20listing-coming%20soon-ffc247" alt="Store listing coming soon">
</p>

An unofficial, lightweight browser extension for **Microsoft Edge, Google Chrome and other Chromium browsers on Windows** that adds a clear captured-pieces tray to [lichess.org](https://lichess.org). It is free, open source, and has no tracking, no analytics and no network requests.

It shows **every** captured piece for both sides, with the rows following the board orientation by default, the game's **overall most recent capture** marked with a red dot, and unmatched material pieces highlighted with a clean **piece-shaped outline and tint**:

- **Gold** when **you** have the material advantage.
- **Red-orange** when your **opponent** has the advantage.
- **Steel blue** when material is level but unmatched pieces remain.

It works even when Lichess's own “Material difference” preference is turned off.

<p>
  <img src="docs/screenshots/compact-example.png" width="380" alt="Compact two-line tray with gold outline and red dot">
  <img src="docs/screenshots/enemy-leads.png" width="380" alt="Compact tray when the opponent leads: red-orange outline and badge">
</p>

## What the search found first

I checked the official site and the main existing enhancement options before building this (December 2026):

| Option | Captured pieces? | Verdict |
| --- | --- | --- |
| **Official Lichess website** | Only an abbreviated **material difference**: unmatched pieces by type, with no choice to show every capture. Turning it off removes the display entirely. | Not enough. |
| **Official desktop app for Windows** | No official Windows desktop app exists. The mobile/beta app has a “Pieces Captured” option, but the website and desktop wrappers do not. Wrappers such as FTWA/PWA only host the same website. | Building a desktop shell would mostly add Electron/WebView weight and still need website injection for this feature. |
| **[LiChess Tools](https://github.com/Siderite/lichessTools)** (Siderite, v2.5.13) | 100+ features, including an optional material difference in puzzles, but no full captured-pieces tray. | Great extension, but it does not solve this request. |
| **Lichess enhancement** | Piece-set, board and sound customisation. | Unrelated. |
| **Assorted userscripts** | Found tools for hiding pieces, opening analysis, custom boards, etc. None provided a chronological all-captures tray with latest/material-lead markers. | Nothing suitable. |

**Decision:** an extension is the right tool. It runs inside the real Lichess site with the user's existing login, boards, piece sets, puzzles and analysis, has no background service or extra application to keep running, and is easy to extend later. See [PUBLISHING.md](PUBLISHING.md) for store and community publishing options.

## Features

### Two modes: compact (default) and full

- **Compact mode** (default) saves vertical space for the move list:
  - Exactly **two slim rows** inside a bordered card and nothing else: the row of the player at the top of the board is on top, so if you play Black the White row is on top and if you play White the Black row is on top (can be turned off to lock the White row on top). Each row shows the pieces captured by that side.
  - **No header, no row labels, no legend.** The card is about **73px** tall at Lichess's desktop side-column width.
  - The **score badge** (`+3` or `=`) sits at the right edge of the **leading side's row**, colored by who leads relative to you.
  - The **unfold chevron button** sits **outside the card border** on the right, so it does not steal the score badge's row slot or add height beyond the two rows.
  - **Auto-width** (on by default, optional) shrinks the tray to the width of the **thickest captured line** and aligns it to the left of the column. Turn it off to stretch to the full column width as before.
  - **Row alignment** is independent of capture order: captured pieces align left by default (natural when new captures append on the right), and can be switched to right alignment in the popup or inline settings.
- **Full mode**:
  - Header with title, score pill, **settings button** (unfolds an inline settings drawer), and collapse button; row labels; optional row score badge; legend.
  - Expand from compact via the tray's outside chevron button, or turn **Compact tray** off in the popup.
  - Collapse from the full header's chevron button, or turn **Compact tray** on in the popup.
- **Color schemes**:
  - **Match Lichess** (default): light/dark flat styling that follows the page's current Lichess theme. In dark mode the black-piece row uses Lichess's muted light grey and the white-piece row uses the game-info card background; in light mode both rows use restrained Lichess greys. The compact area has no enclosing outline — only a vertical divider between the rows and the unfold button, spaced evenly between them and coloured like the unfold button. The divider is vertically inset to run from where the top row's rounded corner becomes straight down to where the bottom row's straight edge begins rounding. Golden outline glows around the tray and rows are disabled; the material-lead badge and piece outlines keep their gold/red-orange meaning.
  - **Classic**: the original dark tray with gold/red-orange accents.
- **More layout options**:
  - **Position**: show the tray on the right only, under right-side player names, under the left game-info player names, or in any combination of those places (including everywhere, or only one side to keep the move list compact).
  - **Compact row colour dots**: none, inside the row's top-left corner, or Lichess-style just left of the row.
  - **Dim matched captures**: when enabled, the label itself becomes a draggable fill slider that controls how translucent matched pieces become.
  - **Piece order**: chronological, or Chess.com-style grouping by type (pawns, bishops, knights, rooks, queens) with identical pieces tightly stacked.
  - **Schematic piece icons**: optional two-tone outline/fill icons based on Lichess's mono shapes, coloured with the active Lichess theme palette. Non-surplus pieces in the Lichess theme also get a subtle theme-coloured contrast outline so dark/light pieces never fade into the background.
  - **Interface language** follows the Lichess language setting automatically (20 major Lichess languages; unsupported languages fall back to English).
- The chosen mode, alignment and color scheme are saved and synced across tabs; expanding/collapsing on the page also updates the open popup.

<p>
  <img src="docs/screenshots/compact-example.png" width="190" alt="Compact tray: leading-row score badge inside the card and unfold chevron outside">
  <img src="docs/screenshots/full-example.png" width="190" alt="Full mode: header, settings gear, labels, legend and collapse button">
  <img src="docs/screenshots/lichess-dark.png" width="150" alt="Match Lichess color scheme in dark theme">
  <img src="docs/screenshots/lichess-light.png" width="150" alt="Match Lichess color scheme in light theme">
</p>

### Hover details for a captured piece

- Hovering any captured figure in the tray highlights:
  - the **square where it was captured** on the board;
  - the **piece that captured it** — on the board if it is still there, or the matching figure in the captured tray if it was itself captured later;
  - the **capturing move** in the move list, scrolling the move list to it when it is out of view.
- **Clicking** a captured figure toggles the concise annotation — **“Captured by [piece icon] at turn #N on [square]”** — for that move: first click shows it, second hides it, third shows it again. The annotation never appears from hovering alone and stays visible after the mouse leaves while toggled on.
- The old verbose browser-native `title` tooltips are gone.
- Highlight colours use Lichess's primary blue in the Match Lichess scheme (and a matching clear blue in Classic), so they stay visible in both light and dark themes.
- Unpinned highlights clear as soon as the pointer leaves the tray.

### Chronological order and the last captured piece

- Every row is a flat strip in **capture order**: **oldest → newest, left → right** by default.
- Rows are **left-aligned by default** and can be right-aligned independently of capture order via **Align captured pieces left**.
- All 15 capturable pieces fit on one line in Lichess's desktop side column in both modes, including the compact row's score badge and outer unfold button.
- The **overall most recent capture** gets a small **red dot with a white ring**.
- There are **no diagonal hatch lines and no red outline on pieces** any more.
- Each side's own newest capture is simply the last piece at its expected edge; tooltips show the capture number and move ply.
- If the newest capture is also an unmatched material piece, it gets the white-ringed red dot **and** the gold/red-orange outline and tint.

### Material difference: piece-shaped outline + tint

- No rounded-square tiles around pieces.
- Unmatched pieces get a **thick outline that follows the piece silhouette itself**, generated from the piece's alpha mask by an SVG filter:
  - uniform thickness on every side, with smooth rounded corners — the same idea as Photoshop's **Stroke: Outside** effect;
  - a translucent gradient tint is masked by the same piece shape, so black pieces become golden/reddish-brown and white pieces become golden/peach/red while keeping their natural shading.
- Outline and tint color code the material lead **from your perspective**:

| Who leads? | Outline + tint | Score badge | Full-mode legend |
| --- | --- | --- | --- |
| **You** lead | **Gold** (`#ffc247`) | Gold | `Gold = your material lead` |
| **Opponent** leads | **Red-orange** (`#ff6b3d`) | Red-orange | `Red = opponent lead` |
| Material level, structural mismatch only | **Steel blue** (`#b7cde4`) | Neutral `=` / `Material even` | `Outline = unmatched` |

- The **score badges** use the same color code as the outlines:
  - Compact row badge: `+N` in gold when you lead, `+N` in red-orange when the opponent leads, or a neutral `=` when material is even.
  - Full header pill: `White +N` / `Black +N` / `Material even`, with the leading pill colored gold or red-orange relative to you.
  - Optional leading-row badge uses the same accent as the header.
- The badge always shows `+N` for the side that leads; **color tells you whether that lead is yours or your opponent's**, and the tooltip says “You are ahead by N” / “Opponent is ahead by N”.
- **Your side** is the side at the **bottom of the board** (the current board orientation). Flip the board and the gold/red-orange coding swaps immediately. This gives a consistent “us vs. them” view on live games, TV, replays, analysis and puzzles.

<p>
  <img src="docs/screenshots/game-panel.png" width="380" alt="Compact mode on a finished game: Black is at the bottom, Black leads, gold outline">
  <img src="docs/screenshots/game-panel-full.png" width="380" alt="Full mode on the same finished game">
</p>

### More

- **Always visible**, even before any capture: empty rows say “No captures yet”.
- **Uses your Lichess piece set** automatically through Lichess's own piece CSS variables; falls back to Unicode pieces if unavailable, or can be set to Unicode permanently.
- **Integrated, non-overlapping layout**
  - Live/TV games: replaces Lichess's small material area in the right-hand column, leaving the native round grid untouched.
  - Analysis, replays, studies and puzzles: sits in the right-hand tools column **above** the move list and creates its own gap, so it never covers moves. Compact mode gives the move list most of the space back.
  - Hides Lichess's small abbreviated material markers by default to avoid duplicate displays.
  - Works in narrow/mobile portrait layouts as well.
- **Live updates** after every move, capture, promotion, en passant, recapture, board flip, analysis navigation step, or mode toggle.
- **Tiny and private**: no runtime dependencies, no background service worker, no analytics, no network requests of its own, only the `storage` permission.

### Marker legend

| Visual | Meaning |
| --- | --- |
| **Gold outline + gold tint** | You lead and this piece is unmatched (part of your material lead). |
| **Red-orange outline + red-orange tint** | Opponent leads and this piece is unmatched. |
| **Steel-blue outline + tint** | Material is level, but unmatched pieces remain (for example rook versus bishop + two pawns). |
| **Red dot with white ring** | The game's overall most recent capture. |
| **No marker** | Matched/equal capture. Order in the row still tells when it was taken. |

![Promotion example: the promoted queen was captured, so Black leads by the shown amount](docs/screenshots/promotion-example.png)

## Screenshots

<table>
  <tr>
    <td><img src="docs/screenshots/game.png" alt="Compact tray at the top of the analysis column on a finished game"><br><sub>Compact mode leaves the move list almost all of its height.</sub></td>
    <td><img src="docs/screenshots/game-full.png" alt="Expanded tray on the same finished game"><br><sub>Full mode adds labels, legend and a collapse button.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/popup.png" alt="Extension popup with compact preview and settings" width="320"><br><sub>Popup: compact preview, settings and reset.</sub></td>
    <td><img src="docs/screenshots/popup-full.png" alt="Extension popup with full preview" width="320"><br><sub>Turning compact mode off previews the full tray.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/tv.png" alt="Compact tray on Lichess TV"><br><sub>Live TV: two rows replace the native material area.</sub></td>
    <td><img src="docs/screenshots/puzzle-panel.png" alt="Compact tray on a Lichess puzzle"><br><sub>Puzzle: captures already missing from the puzzle position are shown too.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/mobile.png" alt="Compact tray above the board in a narrow/mobile layout" width="300"><br><sub>Narrow/mobile portrait layout.</sub></td>
    <td><img src="docs/screenshots/enemy-leads.png" alt="Red-orange outline and badge when the opponent leads"><br><sub>Opponent leads: red-orange outlines, tint and badge.</sub></td>
  </tr>
</table>

## Install on Windows 10/11

The extension is Manifest V3 and needs Chromium 111 or newer. Store listings are being prepared:

- **Microsoft Edge Add-ons:** free listing, pending certification. Link will be added here once approved.
- **Google Chrome Web Store:** one-time registration required; Edge Add-ons listings cannot be installed in Chrome. Until the Chrome listing is live, use the GitHub release ZIP with “Load unpacked” below (or Edge, which can also install from the Chrome Web Store once that listing exists).
- **GitHub Releases:** download `captured-pieces-for-lichess-v1.2.0.zip` from [Releases](https://github.com/Makeshift-Monkey/Captured-Pieces-for-Lichess/releases), extract it, then use “Load unpacked” in Edge/Chrome.

### Microsoft Edge (store)

Once the Edge Add-ons listing is live, open its page in Microsoft Edge and click **Get** → **Add extension**. No developer mode needed.

### Microsoft Edge (developer / unpacked)

1. Use this project folder, extract `dist/captured-pieces-for-lichess-v1.2.0.zip` into a folder you can keep, or select the already-staged `dist/captured-pieces-for-lichess` folder after `npm run pack`.
2. Open **`edge://extensions`** in Edge.
3. Turn on **Developer mode**.
4. Click **Load unpacked** and select the folder that contains `manifest.json` (for this workspace: `L:\projects\web\lichess`).
5. Pin **Captured Pieces for Lichess** from the Extensions toolbar menu.
6. Open or refresh a standard-chess Lichess page. The compact two-line tray appears in the right-hand column; use its chevron to expand.

### Google Chrome (store)

Once the Chrome Web Store listing is live, open its page in Chrome and click **Add to Chrome**. Edge Add-ons cannot be installed from Chrome, so until then use the unpacked install below.

### Google Chrome (developer / unpacked)

1. Open **`chrome://extensions`**.
2. Turn on **Developer mode**.
3. Click **Load unpacked** and select the folder containing `manifest.json`.
4. Refresh Lichess.

### Updating / removing

- After changing files, click the **Reload** button on the extension card and refresh Lichess.
- To remove it, click **Remove** on the extension card. No Lichess settings are modified.

## Using the tray and popup

- Click the **outside chevron** to the right of the compact tray to unfold the full panel.
- In the full header, click the **gear button** to unfold/collapse the inline settings drawer.
- Click the **chevron** in the full header to collapse back to two rows.
- Click the toolbar icon to open the popup; every toggle applies immediately to open Lichess tabs.

| Setting | Default | What it does |
| --- | --- | --- |
| **Enabled** (header switch) | On | Master switch. Off removes the tray and restores Lichess's normal material markers. |
| **Hide Lichess material markers** | On | Hides the native abbreviated material display while the tray is active. Turn off to keep both; the tray gets its own row above the native markers. |
| **Compact tray** | On | Two slim rows with no header/labels/legend; unfold from the outside chevron for the full panel. Off shows the full panel directly. |
| **Newest capture on the right** | On | Oldest → newest, left → right. Off: newest → oldest, left → right. |
| **Align captured pieces left** | On | Left-aligns the captured strips inside their rows independently of capture order; off right-aligns them. |
| **Auto-width panel** | On | Shrinks the tray to the widest captured line, aligned left of the column. Off stretches to the full column width. |
| **Color scheme** | Classic | **Classic** keeps the original dark/gold look. **Match Lichess** follows the page's light/dark theme with flat Lichess greys and no golden row/panel outlines. |
| **Highlight material lead** | On | Piece-shaped outline + tint on unmatched pieces, colored gold when you lead and red-orange when the opponent leads. Off leaves all captured pieces visible with the same counts and keeps the red last-capture dot. |
| **Dim matched captures** | Off | Dims non-surplus, non-last-capture pieces when a material lead exists so the outlined pieces stand out more. The overall last capture is never dimmed. |
| **Match my Lichess piece set** | On | Uses the same SVG pieces as the board through Lichess's `---white-*` / `---black-*` CSS variables. Off uses Unicode pieces. |
| **Row score badges** | On | Full mode only: shows the colored `+N` badge on the leading row. The header pill and compact row badge are always shown. |
| **Show legend** | On | Full mode only: shows the outline and red-dot explanations under the rows. |

The popup includes a live preview that switches between compact and full layouts as you toggle. **Reset to defaults** restores the values above.

## Where it works

| Page | Placement | Notes |
| --- | --- | --- |
| Live / correspondence games | Right-hand column, Lichess material area | Updates after every move. Replaces native material markers by default. |
| Lichess TV | Right-hand column | Updates live, including when TV switches games. “Your side” is the side at the bottom of the board. |
| Analysis board (empty or imported) | Top of the right-hand analysis column, above moves | Imported games with a `[FEN "..."]` PGN header are replayed from that starting position. |
| Finished game replay | Top of the right-hand analysis column | Stepping backward/forward recomputes the exact captures up to the active move. |
| Studies / interactive lessons | Top of the right-hand analysis column | Same analysis layout. |
| Puzzles | Top of the right-hand puzzle column, above the move history | Shows all material missing from the standard starting set so far, including captures before the puzzle position. |

### Supported chess rules and variants

- **Standard chess only.** Variants such as Chess960, Crazyhouse, Atomic, Horde, Antichess, Three-Check and Racing Kings are intentionally left alone; the native Lichess material display is not hidden on those boards.
- The calculator handles castling, promotions, underpromotions, en passant, pins/disambiguation in SAN, and pieces promoted and later captured.
- Kings are never shown as captured pieces (they cannot be captured in standard chess).

## How it works

The extension deliberately avoids relying on Lichess's material display or private network APIs.

1. **Authoritative material totals** come from the board itself:
   `captured = initial material + promotions into that role − promotions out of pawns − pieces currently on the board`.
   This gives exact per-role counts even for promotions and en passant.
2. **Chronological capture order** comes from replaying the active SAN line (Lichess's move list) in `src/logic.js`. The replay resolves pawn pushes/captures, en passant, castling, promotion, piece destinations, disambiguation and pinned-piece candidates, then records each captured piece with its capturer, colour, role and ply.
3. **Surplus highlighting** compares the two sides' captured counts per role: if White captured two knights and Black captured one, one of White's captured knights is unmatched. This is the same per-role cancellation Lichess uses for “material difference”. Piece values: pawn 1, knight/bishop 3, rook 5, queen 9.
4. **Perspective** comes from the board orientation class (`.cg-wrap.orientation-white` / `.orientation-black`). The bottom side is “us”; `Logic.advantageFor` turns that into `player` (gold), `enemy` (red-orange) or `even` (steel/neutral). An observer on the board wrapper recolors the tray immediately when the board is flipped.
5. **The outline** is a real alpha-based stroke, not a drop shadow chain:
   - The content script injects a hidden SVG `<defs>` block with one filter per accent color.
   - Each filter takes `SourceAlpha`, applies `feGaussianBlur` (`stdDeviation="1.85"`), then thresholds the blurred alpha with `feComponentTransfer` (`slope="18"`, `intercept="-3.6"`). This expands the silhouette uniformly by about 1.5px in every direction with rounded corners.
   - `feFlood` + `feComposite` color that expanded silhouette; `feMerge` places it behind `SourceGraphic`.
   - The tint overlay uses the piece SVG itself as a CSS mask (`mask-image: var(--lcp-icon)`) filled with a gold/red-orange gradient at 40% opacity, so the natural piece shading stays visible.
6. **The red dot** is a separate small span on the overall latest capture: a red circle with a white ring. There is no hatch or red outline.
7. **Displays and updates** use scoped CSS and a few targeted `MutationObserver`s on the board, move list, host element and board-orientation wrapper, plus a lightweight 1.2s safety reconciliation. No timers run per animation frame unless something actually changed.

If the move list cannot be replayed (for example after a future Lichess redesign), the tray still shows the correct per-role piece totals and gold/red-orange unmatched outlines, but safely omits chronological/last-capture flags instead of guessing.

### Permissions and privacy

- `storage` — sync the popup settings and compact/full mode across Lichess tabs/extension contexts.
- Content script access to `https://lichess.org/*` only.
- No `host_permissions`, no background worker, no remote code, no analytics, no requests to third-party servers.
- Piece images are simply the current Lichess page's own images referenced through its CSS variables.
- See [PRIVACY.md](PRIVACY.md) for the store-ready privacy statement.

## Publishing

Store publication is prepared: **Microsoft Edge Add-ons** first, then **Chrome Web Store** for a normal Chrome install (Edge Add-ons listings cannot be installed from Chrome). See:

- [PUBLISHING.md](PUBLISHING.md) — license research (MIT is the Lichess-extension norm), Edge/Chrome submission steps, listing copy, privacy disclosures and generated store assets in `store/`.
- [PROMOTION.md](PROMOTION.md) — realistic visibility/monetization analysis and the permission-first Lichess launch plan (official **Extend Lichess** page, Forum, Discord, users team, GitHub/Reddit rules).
- [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) — MIT code license and attribution for the Lichess cburnett knight used in the icon.

Store links will be added here once the listings are live. Current listing draft: [`store/listing.md`](store/listing.md).

## Known limits

- Built and verified against the current `lichess.org` DOM (December 2026). Lichess can change markup at any time; the most likely breakage point is the move-list element names used for SAN replay, which degrades gracefully as described above.
- Standard chess only; variants keep the native display.
- A live game started from a custom FEN rather than the standard array is not a target (standard finished games and imported analysis with a PGN FEN are supported).
- On pages without a personal side (TV, analysis, puzzle), “your side” is the side at the bottom of the board. Flip the board to view the other perspective.
- In a puzzle, pieces captured in the source game before the puzzle position are included because they are genuinely missing from the starting chess set.
- Store publication is in progress (Edge Add-ons first, then Chrome Web Store); until the listings are live, install the GitHub release ZIP or load the folder unpacked.

## Development

Requirements: Node.js 20+ (developed on Node 24) and npm on Windows.

```powershell
npm install          # only needed for tests/tooling (runtime has no dependencies)
npm test             # 41 unit tests for capture math, SAN replay, hover details, rows, advantage perspective, settings
npm run test:e2e     # real extension in Edge + deterministic fixture + real lichess.org smoke tests
npm run pack         # builds dist/captured-pieces-for-lichess-v1.2.0.zip
node scripts/render-icons.mjs   # regenerates icons/*.png from icons/icon.svg
node scripts/make-assets.mjs    # regenerates store/*.png and docs/hero.png from screenshots/icons
```

- `npm test` uses Node's built-in test runner (`tests/logic.test.js`, `tests/settings.test.js`).
- `npm run test:e2e` launches a **visible Microsoft Edge window** (Lichess's bot protection blocks headless automation). It finds the extension ID through `edge://extensions-internals`, verifies the compact and full popup previews both fit within 600px, serves a deterministic Lichess-shaped fixture at a `https://lichess.org/__lcp-fixture__` URL, and checks:
  - compact mode contains exactly two rows inside the card plus the outside unfold button, with panel height equal to two rows + gap + frame and no header/labels/legend;
  - the unfold button sits outside the card border, and the score badge sits on the leading row at its right edge;
  - auto-width shrinks/aligned-left to the widest line by default, can be switched to full width from the popup, and still fits 15 captured pieces plus its badge;
  - the full header's settings button unfolds the inline settings drawer and inline changes sync to the popup;
  - exact chronological rows and latest-dot placement across every ply, including en passant and promotion-then-capture;
  - no diagonal hatch backgrounds remain and only the overall latest capture shows the dot;
  - gold outlines/tints when the player leads, red-orange when the opponent leads, steel when material is even, via board flip and fixture scenarios;
  - no rounded-square tile (outer background/shadow) and the SVG outline filter + masked gradient tint are attached to the piece glyph;
  - the expand/collapse buttons sync with the popup, and every popup setting propagates live to the tab;
  - the Match Lichess color scheme follows dark/light theme classes, uses the matching row colors, removes golden panel/row outlines and keeps only the evenly-spaced right divider;
  - hovering captured pieces highlights the captured square, capturing piece (board or captured tray) and capturing move and scrolls the move list to it, without showing the annotation; leaving clears the highlight;
  - clicking a captured piece toggles only the pinned annotation (show → hide → show) without disabling hover highlighting;
  - a 15-piece compact row fits on one line at the 341px column width (with its score badge and unfold button);
  - real-site checks on live TV, a 116-ply finished game with backward navigation, the daily puzzle and the empty analysis board, including real Lichess SVG piece icons and the tint overlay.
- Screenshots are written to `tests/artifacts/`; the curated ones in `docs/screenshots/` are copied from there.
- Set `LCP_E2E_BROWSER` to override the browser path. Edge is preferred for E2E because current official Chrome builds ignore the command-line `--load-extension` flag that Playwright uses.
- Real-site E2E uses the public game `https://lichess.org/game/NquLeFCN/black`; if that game ever becomes unavailable, update `GAME_ID` in `tests/e2e.mjs`.

### Project structure

```text
manifest.json            Manifest V3 definition (storage only, no background worker)
popup.html               Toolbar popup markup + compact/full live previews + preview filters
src/
  logic.js               Pure logic: FEN parsing, SAN replay, capture math, rows, advantage perspective
  settings.js            Shared defaults + chrome.storage.sync/localStorage adapter
  content.js             Page detection, DOM extraction, observers, panel, SVG outline filters, compact/full toggle
  content.css            Tray styling, piece SVG outline/tint, markers, host layouts, compact/full modes, mobile
  popup.js               Popup toggles, preview switching, serialized saves, storage subscription
  popup.css              Popup styling
icons/                   SVG source (cburnett knight + red last-capture dot) + rendered 16/32/48/128 PNGs
scripts/
  render-icons.mjs       SVG -> PNG icon renderer
  make-assets.mjs        Store screenshots, promo tiles and GitHub hero renderer
  pack.mjs               Builds the clean release ZIP
tests/
  logic.test.js          Unit tests for chess/capture/advantage logic
  settings.test.js       Unit tests for settings storage fallback/sync
  e2e.mjs                Playwright + Edge end-to-end tests
docs/screenshots/        Screenshots used in this README and PUBLISHING.md
docs/index.html          GitHub Pages landing page
docs/privacy.html        Public privacy policy page for store listings
docs/hero.png            GitHub README / social hero image
store/                   Store listing copy and generated Edge/Chrome assets
dist/                    Packaged release ZIP (after npm run pack)
README.md                User + developer guide
PUBLISHING.md            License research, store submission and assets
PROMOTION.md             Visibility, monetization and Lichess launch strategy
PRIVACY.md               Store-ready privacy policy
LICENSE                  MIT license (code)
THIRD-PARTY-NOTICES.md   Icon / cburnett knight attribution
```

## Adding more features later

The project is intentionally split so new Lichess enhancements can be added without touching the capture engine:

- Add a new content script module under `src/` and list it in `manifest.json` (or extend `content.js` with another feature module).
- Put reusable site logic in `logic.js` (pure, unit-tested) and display code in `content.js` / `content.css`.
- Add any new toggle to `DEFAULTS` in `settings.js` and to the popup UI; storage sync and content-script updates are already wired up.

## Troubleshooting

- **I only see two rows and a small chevron:** that is compact mode. Click the chevron to unfold the full panel, or turn off **Compact tray** in the popup.
- **No tray on a page:** confirm the master switch is on, the board is standard chess, and refresh the tab after loading/reloading the extension.
- **The badge or outlines are red-orange:** the opponent currently has the material lead from the bottom-of-board perspective. Flip the board to change which side is “you”.
- **I expected gold outlines but got steel-blue:** material is level, but unmatched pieces still exist (for example rook versus bishop + two pawns); steel is the neutral “no advantage yet” accent.
- **Tray shows pieces but no red latest dot:** this happens only if SAN replay failed (for example Lichess renamed its move-list tags). Material counts and outlines are still correct. Check the browser console for `[Captured Pieces]` debug messages and update selectors in `content.js`.
- **I still see Lichess's small material icons:** turn on **Hide Lichess material markers** in the popup.
- **Order feels backwards:** turn off **Newest capture on the right**.
- **Extension disappeared after a browser update:** open `edge://extensions` / `chrome://extensions`, enable Developer mode, and Load unpacked again if needed (or install from the store listing once it is live).

## License

- **Code, tests, scripts and documentation:** [MIT](LICENSE) © 2026 Makeshift Monkey.
- **Icon artwork:** adapted from the Lichess default **cburnett** knight by Colin M.L. Burnett; released under CC BY-SA 3.0 or GPL-3.0-or-later (at your option). See [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
- **Trademark:** unofficial community project, not affiliated with or endorsed by Lichess. “Lichess” is used only to describe compatibility.
