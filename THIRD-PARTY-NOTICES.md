# Third-party notices

Captured Pieces for Lichess is independent, unofficial software. It is not
affiliated with, sponsored by, or endorsed by Lichess.

## Extension icon — cburnett knight

The extension icon (`icons/icon.svg` and the rendered `icons/icon*.png` files)
is an adaptation of the default Lichess chess piece set **cburnett**:

- **Work:** black knight (`bN.svg`) from the cburnett chess piece set
- **Author:** Colin M.L. Burnett (Cburnett)
- **Source used:** <https://github.com/lichess-org/lila/blob/master/public/piece/cburnett/bN.svg>
- **Lichess licensing note:** <https://github.com/lichess-org/lila/blob/master/COPYING.md> lists
  `public/piece/cburnett` as **GPL-2.0-or-later**.
- **Original Wikimedia Commons file:** <https://commons.wikimedia.org/wiki/File:Chess_ndt45.svg>
  (the author also published the original piece under CC BY-SA 3.0, BSD,
  GFDL 1.2-or-later, and GPL-2.0-or-later; you may choose a license. Later
  minor SVG adjustments on Commons are credited there to Antonsusi and
  Apathor).
- **Changes by Makeshift Monkey:** placed on a rounded gold tile with a shine,
  drop shadow, and a white-ringed red "last capture" dot, matching the
  extension's in-page tray.

The adapted icon artwork is made available under **CC BY-SA 3.0**
(<https://creativecommons.org/licenses/by-sa/3.0/>) or
**GPL-3.0-or-later** (<https://www.gnu.org/licenses/gpl-3.0.html>), at your
option. The rest of the extension's source code is licensed under the MIT
License (see [LICENSE](LICENSE)).

## Schematic piece icon shapes — Lichess mono pieces

The optional schematic piece icons in `src/schematic.js` reuse simplified path
data from the **mono** piece set in the Lichess repository
(`public/piece/mono/P.svg`, `N.svg`, `B.svg`, `R.svg`, `Q.svg` at
<https://github.com/lichess-org/lila>). They are recoloured at runtime with
theme CSS variables; no external assets are fetched.

## Screenshots and promotional artwork

Screenshots and store/promotional images in `docs/`, `store/`, and `tests/`
show the extension running on lichess.org. The Lichess name, website design,
and the piece artwork visible in those screenshots belong to their respective
authors and are used only to describe and illustrate compatibility with
Lichess.

## Lichess trademark

"Lichess" is used only to describe compatibility and the target website. The
extension does not use the official Lichess logo or imply endorsement by
Lichess.
