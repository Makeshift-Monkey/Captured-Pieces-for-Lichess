/*
 * Renders store listing art and the GitHub hero image from the real extension
 * screenshots and icons.
 * Usage: node scripts/make-assets.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const storeDir = path.join(root, 'store');
fs.mkdirSync(storeDir, { recursive: true });

const candidates = [
  process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'
].filter(Boolean);

const executablePath = candidates.find((candidate) => fs.existsSync(candidate));
if (!executablePath) {
  console.error('No Chrome/Edge executable found. Set CHROME_PATH.');
  process.exit(1);
}

const read = (rel) => fs.readFileSync(path.join(root, rel));
const dataUrl = (rel) => `data:image/png;base64,${read(rel).toString('base64')}`;

const heroMetaPath = path.join(root, 'scripts', 'hero-shot-meta.json');
const heroMeta = fs.existsSync(heroMetaPath)
  ? JSON.parse(fs.readFileSync(heroMetaPath, 'utf8'))
  : {
      focusClip: { x: 369.55, y: 54.5, width: 1074.7, height: 718.275 },
      panelRect: { x: 1092.825, y: 108.5, width: 171.6, height: 70.2 }
    };

const img = {
  icon: dataUrl('icons/icon128.png'),
  compact: dataUrl('docs/screenshots/compact-example.png'),
  enemy: dataUrl('docs/screenshots/enemy-leads.png'),
  full: dataUrl('docs/screenshots/full-example.png'),
  lichessFull: dataUrl('docs/screenshots/lichess-full.png'),
  dark: dataUrl('docs/screenshots/lichess-dark.png'),
  light: dataUrl('docs/screenshots/lichess-light.png'),
  game: dataUrl('docs/screenshots/game.png'),
  gameFocus: dataUrl('docs/screenshots/game-focus.png'),
  gameFull: dataUrl('docs/screenshots/game-full.png'),
  gamePanel: dataUrl('docs/screenshots/game-panel.png'),
  gamePanelFull: dataUrl('docs/screenshots/game-panel-full.png'),
  gameClassic: dataUrl('docs/screenshots/game-classic.png'),
  gameClassicPanel: dataUrl('docs/screenshots/game-classic-panel.png'),
  gameSchematic: dataUrl('docs/screenshots/game-schematic.png'),
  schematicPanel: dataUrl('docs/screenshots/schematic-panel.png'),
  nicknames: dataUrl('docs/screenshots/nicknames.png'),
  puzzle: dataUrl('docs/screenshots/puzzle.png'),
  tv: dataUrl('docs/screenshots/tv.png'),
  mobile: dataUrl('docs/screenshots/mobile.png'),
  popup: dataUrl('docs/screenshots/popup.png'),
  popupFull: dataUrl('docs/screenshots/popup-full.png'),
  heroGameFocus: dataUrl('docs/screenshots/hero-game-focus.png'),
  heroPanel: dataUrl('docs/screenshots/hero-panel.png')
};

const FONT = '"Segoe UI Variable Display", "Segoe UI", system-ui, -apple-system, Arial, sans-serif';

const baseCss = `
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; }
  body {
    font-family: ${FONT};
    color: #f4f7fb;
    -webkit-font-smoothing: antialiased;
    overflow: hidden;
  }
  .bg {
    position: absolute; inset: 0;
    background:
      radial-gradient(900px 520px at 8% 4%, rgba(255, 194, 71, 0.20), transparent 62%),
      radial-gradient(760px 520px at 96% 96%, rgba(240, 62, 62, 0.12), transparent 60%),
      linear-gradient(135deg, #0a1119 0%, #111d29 55%, #0b141d 100%);
  }
  .bg::after {
    content: "";
    position: absolute; inset: 0;
    background-image:
      linear-gradient(45deg, rgba(255,255,255,0.028) 25%, transparent 25%, transparent 75%, rgba(255,255,255,0.028) 75%),
      linear-gradient(45deg, rgba(255,255,255,0.028) 25%, transparent 25%, transparent 75%, rgba(255,255,255,0.028) 75%);
    background-size: 96px 96px;
    background-position: 0 0, 48px 48px;
    mask-image: linear-gradient(180deg, rgba(0,0,0,0.85), rgba(0,0,0,0.25));
  }
  .content { position: relative; z-index: 1; height: 100%; }
  .icon { display: block; filter: drop-shadow(0 12px 24px rgba(0,0,0,0.45)); }
  .gold { color: #ffc247; }
  .red { color: #ff6b5e; }
  .muted { color: #9db0c2; }
  .card {
    background: linear-gradient(180deg, rgba(255,255,255,0.075), rgba(255,255,255,0.035));
    border: 1px solid rgba(255,255,255,0.13);
    border-radius: 22px;
    box-shadow: 0 22px 60px rgba(0,0,0,0.38);
  }
  .lightStage {
    background: linear-gradient(180deg, #f4f6f9, #e7ecf2);
    border-radius: 18px;
    display: flex; align-items: center; justify-content: center;
    box-shadow: inset 0 1px 0 rgba(255,255,255,0.7);
  }
  .screen {
    display: block; width: 100%; height: auto;
    border-radius: 16px;
    border: 1px solid rgba(255,255,255,0.2);
    box-shadow: 0 26px 70px rgba(0,0,0,0.5);
  }
  .pill {
    display: inline-flex; align-items: center; gap: 9px;
    padding: 9px 14px;
    border-radius: 999px;
    background: rgba(255,255,255,0.07);
    border: 1px solid rgba(255,255,255,0.12);
    font-size: 16px; font-weight: 600; color: #dbe5ef;
    white-space: nowrap;
  }
  .swatch { width: 12px; height: 12px; border-radius: 50%; flex: 0 0 12px; }
  .swatch.gold { background: #ffc247; box-shadow: 0 0 12px rgba(255,194,71,0.65); }
  .swatch.reddot { background: #f03e3e; border: 3px solid #fff; box-shadow: 0 0 0 1px rgba(0,0,0,0.2); width: 18px; height: 18px; flex-basis: 18px; }
  .swatch.orange { background: #ff6b3d; box-shadow: 0 0 12px rgba(255,107,61,0.55); }
  .swatch.blue { background: #b7cde4; }
  .eyebrow {
    display: inline-block; font-size: 15px; font-weight: 800; letter-spacing: 0.14em;
    text-transform: uppercase; color: #ffc247; margin-bottom: 14px;
  }
`;

function doc({ w, h, css = '', body }) {
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    ${baseCss}
    html, body { width: ${w}px; height: ${h}px; }
    ${css}
  </style></head><body><div class="bg"></div><div class="content">${body}</div></body></html>`;
}

function pitchCss({ pad = 52, left = 384, gap = 42, title = 54, icon = 92, lead = 20 }) {
  return `
    .pitch { height: 100%; padding: ${pad}px 54px; display: flex; gap: ${gap}px; align-items: stretch; }
    .left { flex: 0 0 ${left}px; display: flex; flex-direction: column; justify-content: center; }
    .brandRow { display: flex; align-items: center; gap: 18px; margin-bottom: 26px; }
    .brandRow .icon { width: ${icon}px; height: ${icon}px; }
    .brandName { font-size: 20px; font-weight: 800; letter-spacing: 0.02em; }
    .brandSub { font-size: 16px; color: #ffc247; font-weight: 700; margin-top: 2px; }
    h1 { margin: 0 0 16px; font-size: ${title}px; line-height: 1.03; letter-spacing: -0.025em; font-weight: 800; }
    h1 .gold { display: block; }
    .lead { margin: 0 0 24px; font-size: ${lead}px; line-height: 1.35; color: #c3d1df; font-weight: 500; }
    .features { display: flex; flex-direction: column; gap: 12px; }
    .feat { display: flex; align-items: flex-start; gap: 12px; font-size: 17px; line-height: 1.3; color: #e4ecf4; }
    .feat .swatch { margin-top: 5px; }
    .feat b { font-weight: 750; color: #fff; }
    .feat small { display: block; color: #93a6b9; font-size: 14.5px; margin-top: 2px; font-weight: 500; }
    .foot { margin-top: 26px; font-size: 13.5px; color: #7f93a6; letter-spacing: 0.01em; }
    .right { flex: 1; min-width: 0; display: flex; flex-direction: column; justify-content: center; gap: 18px; }
  `;
}

const BRAND_ROW = `
  <div class="brandRow">
    <img class="icon" src="${img.icon}" alt="">
    <div>
      <div class="brandName">CAPTURED PIECES</div>
      <div class="brandSub">for lichess.org</div>
    </div>
  </div>
`;

const FEATURES_CAPTURE = `
  <div class="features">
    <div class="feat"><span class="swatch gold"></span><div><b>Compact or full panel</b><small>Two slim rows by default; unfold for labels, legend and settings.</small></div></div>
    <div class="feat"><span class="swatch blue"></span><div><b>Match Lichess and Classic</b><small>Dark/light Match Lichess default plus the colorful Classic scheme.</small></div></div>
    <div class="feat"><span class="swatch gold"></span><div><b>Every capture, in order</b><small>Oldest → newest, red dot on the latest capture, gold/red lead outlines.</small></div></div>
    <div class="feat"><span class="swatch reddot"></span><div><b>Schematic figurines &amp; profile Elo</b><small>Two-tone filled icons and optional top-bar profile rating.</small></div></div>
  </div>
`;

const FEATURES_POPUP = `
  <div class="features">
    <div class="feat"><span class="swatch gold"></span><div><b>Compact or full panel</b><small>Two slim rows by default; gear for inline settings, chevron to unfold.</small></div></div>
    <div class="feat"><span class="swatch blue"></span><div><b>Match Lichess &amp; Classic schemes</b><small>Dark/light Match Lichess by default, or the colorful Classic tray.</small></div></div>
    <div class="feat"><span class="swatch gold"></span><div><b>Schematic, piece sets &amp; profile Elo</b><small>Two-tone move-history icons, your piece set, optional profile rating.</small></div></div>
    <div class="feat"><span class="swatch orange"></span><div><b>Auto-width, alignment, nicknames, dimming</b><small>Nickname trays with a separate score-badge style and dim slider.</small></div></div>
    <div class="feat"><span class="swatch blue"></span><div><b>Settings sync across tabs</b><small>Changes apply instantly to open Lichess tabs.</small></div></div>
  </div>
`;

const FEATURES_COMPARE = `
  <div class="features">
    <div class="feat"><span class="swatch gold"></span><div><b>Compact = two slim rows</b><small>No header, no labels, no legend — gear beside the unfold chevron.</small></div></div>
    <div class="feat"><span class="swatch blue"></span><div><b>Gear opens settings, chevron folds</b><small>When the right tray is off, only the gear remains reachable.</small></div></div>
    <div class="feat"><span class="swatch gold"></span><div><b>Full panel when you want detail</b><small>Row labels, score pill, legend, settings gear and collapse button.</small></div></div>
    <div class="feat"><span class="swatch orange"></span><div><b>Match Lichess default · Classic colorful</b><small>Dark/light Match Lichess by default, or the rich Classic tray.</small></div></div>
  </div>
`;

const FEATURES_LEAD = `
  <div class="features">
    <div class="feat"><span class="swatch gold"></span><div><b>Gold = you lead</b><small>Unmatched pieces get a piece-shaped outline and light tint.</small></div></div>
    <div class="feat"><span class="swatch orange"></span><div><b>Red-orange = opponent leads</b><small>Colors are relative to the side at the bottom of the board.</small></div></div>
    <div class="feat"><span class="swatch blue"></span><div><b>Steel blue = material level</b><small>Unmatched pieces remain, but neither side is ahead.</small></div></div>
    <div class="feat"><span class="swatch reddot"></span><div><b>Red dot = latest capture</b><small>Always marks the game's most recent capture, even if it is also unmatched.</small></div></div>
  </div>
`;

const FEATURES_PAGES = `
  <div class="features">
    <div class="feat"><span class="swatch gold"></span><div><b>Live games &amp; correspondence</b><small>Updates after every move, capture, promotion or board flip.</small></div></div>
    <div class="feat"><span class="swatch orange"></span><div><b>Lichess TV</b><small>Two rows replace the native material area and follow the TV game.</small></div></div>
    <div class="feat"><span class="swatch blue"></span><div><b>Analysis, replay &amp; studies</b><small>Steps through captures as you navigate the move list.</small></div></div>
    <div class="feat"><span class="swatch gold"></span><div><b>Puzzles</b><small>Shows all material missing from the starting set so far.</small></div></div>
    <div class="feat"><span class="swatch blue"></span><div><b>Narrow &amp; mobile layouts</b><small>Fits above the board in portrait layouts.</small></div></div>
  </div>
`;

function trayStage(src, label, { scale = 2, width = 620, height = null } = {}) {
  return `
    <div class="trayCard card">
      <div class="trayLabel">${label}</div>
      <div class="lightStage" style="height:${height ?? Math.round(73 * scale + 44)}px">
        <img src="${src}" style="width:${Math.round(width)}px;display:block">
      </div>
    </div>
  `;
}

function pitchSlide({ features, right, eyebrow = 'Captured Pieces for Lichess', title, lead, cssExtra = '', pitch = {} }) {
  return doc({
    w: 1280,
    h: 800,
    css: `
      ${pitchCss(pitch)}
      .trayCard { padding: 14px 16px 16px; }
      .trayLabel { font-size: 14px; font-weight: 700; color: #b9c9d9; margin: 0 0 10px 4px; letter-spacing: 0.02em; }
      .stackCard { padding: 16px; }
      .cardLabel { font-size: 14px; font-weight: 700; color: #b9c9d9; margin: 0 0 10px 4px; }
      .twoCol { display: flex; gap: 18px; }
      .twoCol > * { flex: 1; min-width: 0; }
      ${cssExtra}
    `,
    body: `
      <div class="pitch">
        <div class="left">
          ${BRAND_ROW}
          <span class="eyebrow">${eyebrow}</span>
          <h1>${title}</h1>
          <p class="lead">${lead}</p>
          ${features}
          <div class="foot">Unofficial community extension · Free &amp; open source</div>
        </div>
        <div class="right">${right}</div>
      </div>
    `
  });
}

function buildScreenshot1() {
  const right = `
    <img class="screen" src="${img.gameFocus}" alt="">
    <div class="trayCard card">
      <div class="trayLabel">Actual tray on a finished game — compact mode, zoomed</div>
      <div class="lightStage" style="height:200px">
        <img src="${img.gamePanel}" style="width:480px;display:block">
      </div>
    </div>
  `;
  return pitchSlide({
    eyebrow: 'Every capture, in order',
    title: 'See every<br>captured piece.<br><span class="gold">At a glance.</span>',
    lead: 'A compact captured-pieces tray for lichess.org — Match Lichess dark/light by default or Classic, with the newest capture marked in red and material lead outlined in gold or red-orange.',
    features: FEATURES_CAPTURE,
    right,
    pitch: { title: 48, lead: 18, pad: 46, left: 392, gap: 40 },
    cssExtra: `
      .right { gap: 16px; }
      .screen { width: auto; max-width: 100%; max-height: 410px; margin: 0 auto; }
    `
  });
}

function buildScreenshot2() {
  const right = `
    <div class="twoCol" style="align-items:flex-start">
      <div class="stackCard card" style="flex:0 0 416px">
        <div class="cardLabel">Popup &amp; live preview</div>
        <div class="lightStage" style="padding:12px;background:linear-gradient(180deg,#f7f9fc,#e9eef4)">
          <img src="${img.popup}" style="width:100%;display:block;border-radius:14px;box-shadow:0 12px 30px rgba(15,25,40,0.25)">
        </div>
      </div>
      <div style="display:flex;flex-direction:column;gap:18px;flex:1;min-width:0">
        <div class="stackCard card">
          <div class="cardLabel">Full panel</div>
          <div class="lightStage" style="height:236px">
            <img src="${img.full}" style="width:280px;display:block">
          </div>
        </div>
        <div class="stackCard card">
          <div class="cardLabel">Match Lichess light / dark</div>
          <div class="lightStage" style="height:170px;gap:12px;padding:12px">
            <div style="background:#fff;border-radius:12px;padding:8px"><img src="${img.light}" style="width:128px;display:block"></div>
            <div style="background:#161b22;border-radius:12px;padding:8px"><img src="${img.dark}" style="width:128px;display:block"></div>
          </div>
        </div>
      </div>
    </div>
  `;
  return pitchSlide({
    eyebrow: 'Settings & themes',
    title: 'Make it<br><span class="gold">yours.</span>',
    lead: 'Compact or full, classic or Match Lichess, your piece set, auto-width and more — all from a clean popup and an inline settings drawer.',
    features: FEATURES_POPUP,
    right,
    pitch: { title: 48, lead: 18, pad: 46, left: 376, gap: 38 }
  });
}

function buildScreenshot3() {
  const right = `
    <div class="stackCard card">
      <div class="cardLabel">Compact — two slim rows, gear beside the unfold chevron</div>
      <div class="lightStage" style="height:204px;gap:28px;padding:12px 22px">
        <img src="${img.compact}" style="width:232px;display:block">
        <div style="width:1px;height:116px;background:#cfd8e3"></div>
        <div style="display:flex;flex-direction:column;gap:8px">
          <div style="background:#fff;border-radius:10px;padding:7px"><img src="${img.light}" style="width:136px;display:block"></div>
          <div style="background:#161b22;border-radius:10px;padding:7px"><img src="${img.dark}" style="width:136px;display:block"></div>
        </div>
      </div>
    </div>
    <div class="stackCard card">
      <div class="cardLabel">Full — header, row labels, legend, settings gear and collapse button</div>
      <div class="lightStage" style="height:392px">
        <img src="${img.full}" style="width:560px;display:block">
      </div>
    </div>
  `;
  return pitchSlide({
    eyebrow: 'Compact by default',
    title: 'Small by default.<br><span class="gold">Full on demand.</span>',
    lead: 'The compact tray keeps the move list visible; one click unfolds the complete panel with labels, legend and inline settings.',
    features: FEATURES_COMPARE,
    right,
    pitch: { title: 44, lead: 18, pad: 44, left: 384, gap: 40 },
    cssExtra: `.right { gap: 18px; }`
  });
}

function buildScreenshot4() {
  const right = `
    <div class="twoCol">
      <div class="stackCard card">
        <div class="cardLabel">You lead — gold outline + gold score</div>
        <div class="lightStage" style="height:175px">
          <img src="${img.compact}" style="width:250px;display:block">
        </div>
      </div>
      <div class="stackCard card">
        <div class="cardLabel">Opponent leads — red-orange outline + score</div>
        <div class="lightStage" style="height:175px">
          <img src="${img.enemy}" style="width:250px;display:block">
        </div>
      </div>
    </div>
    <div class="stackCard card">
      <div class="cardLabel">Latest capture — white-ringed red dot, even on an unmatched piece</div>
      <div class="lightStage" style="height:190px">
        <img src="${img.gamePanel}" style="width:460px;display:block">
      </div>
    </div>
    <div class="stackCard card">
      <div class="cardLabel">Flip the board — the gold / red-orange perspective swaps immediately</div>
      <div class="lightStage" style="height:120px;padding:8px 18px">
        <div style="display:flex;align-items:center;gap:22px">
          <img src="${img.gamePanel}" style="width:290px;display:block">
          <div style="font-size:22px;font-weight:800;color:#263445">⇄</div>
          <img src="${img.enemy}" style="width:200px;display:block">
        </div>
      </div>
    </div>
  `;
  return pitchSlide({
    eyebrow: 'Material lead & last capture',
    title: 'Gold = you lead.<br><span class="red">Red = they lead.</span>',
    lead: 'Unmatched pieces get a clean piece-shaped outline and tint, always from the perspective of the bottom of the board. The red dot always marks the latest capture.',
    features: FEATURES_LEAD,
    right,
    pitch: { title: 44, lead: 17.5, pad: 44, left: 382, gap: 36, icon: 84 },
    cssExtra: `.right { gap: 14px; } .lead { margin-bottom: 18px; } .feat { font-size: 16px; } .feat small { font-size: 13.5px; }`
  });
}

function buildScreenshot5() {
  const right = `
    <div style="display:flex;gap:20px;align-items:stretch">
      <div style="display:flex;flex-direction:column;gap:18px;flex:1;min-width:0">
        <div class="stackCard card">
          <div class="cardLabel">Lichess TV — live, follows the TV game</div>
          <div class="lightStage" style="height:290px;padding:10px;overflow:hidden">
            <img src="${img.tv}" style="width:405px;display:block;border-radius:10px;border:1px solid #cfd8e3">
          </div>
        </div>
        <div class="stackCard card">
          <div class="cardLabel">Puzzle — all missing material, including before the puzzle</div>
          <div class="lightStage" style="height:290px;padding:10px;overflow:hidden">
            <img src="${img.puzzle}" style="width:405px;display:block;border-radius:10px;border:1px solid #cfd8e3">
          </div>
        </div>
      </div>
      <div class="stackCard card" style="flex:0 0 264px;display:flex;flex-direction:column">
        <div class="cardLabel">Narrow / mobile layout</div>
        <div class="lightStage" style="flex:1;padding:14px;background:linear-gradient(180deg,#f4f6f9,#e5ebf2)">
          <img src="${img.mobile}" style="width:198px;display:block;border-radius:18px;border:1px solid #c8d3df;box-shadow:0 14px 32px rgba(20,35,55,0.22)">
        </div>
      </div>
    </div>
  `;
  return pitchSlide({
    eyebrow: 'On every Lichess page',
    title: 'Live games, TV,<br>analysis, puzzles.<br><span class="gold">All covered.</span>',
    lead: 'One lightweight content script adds the same captured-pieces tray to live games, Lichess TV, analysis, replays, studies and puzzles — including narrow layouts.',
    features: FEATURES_PAGES,
    right,
    pitch: { title: 43, lead: 18, pad: 44, left: 380, gap: 36 },
    cssExtra: `.right { justify-content:center; }`
  });
}

function buildSmallPromo() {
  return doc({
    w: 440,
    h: 280,
    css: `
      .sp { height: 100%; padding: 22px 24px; display: flex; flex-direction: column; }
      .spTop { display: flex; align-items: center; gap: 16px; }
      .spTop .icon { width: 84px; height: 84px; }
      .spTitle { font-size: 29px; font-weight: 800; letter-spacing: -0.02em; line-height: 1.05; }
      .spSub { font-size: 20px; font-weight: 750; color: #ffc247; margin-top: 3px; }
      .spTag { margin: 10px 0 12px; font-size: 14px; color: #c6d3e1; line-height: 1.3; }
      .spShots { display: flex; gap: 10px; margin-top: auto; }
      .spShot { flex: 1; background: linear-gradient(180deg,#f4f6f9,#e7ecf2); border-radius: 12px; padding: 8px 9px; display: flex; align-items: center; justify-content: center; box-shadow: inset 0 1px 0 #fff; }
      .spShot img { width: 158px; display: block; }
    `,
    body: `
      <div class="sp">
        <div class="spTop">
          <img class="icon" src="${img.icon}" alt="">
          <div>
            <div class="spTitle">Captured Pieces</div>
            <div class="spSub">for Lichess</div>
          </div>
        </div>
        <div class="spTag">Every capture, in order. Red dot = last capture. Gold / red = material lead.</div>
        <div class="spShots">
          <div class="spShot"><img src="${img.compact}" alt=""></div>
          <div class="spShot"><img src="${img.enemy}" alt=""></div>
        </div>
      </div>
    `
  });
}

const HERO_VARIANTS = {
  glass: {
    label: 'Glass UI',
    accent: '#ffc247',
    css: `
      background: linear-gradient(135deg, rgba(255,255,255,0.18), rgba(255,255,255,0.055));
      border: 1px solid rgba(255,222,150,0.42);
      box-shadow: 0 24px 60px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.38), 0 0 0 1px rgba(255,194,71,0.12);
      backdrop-filter: blur(16px) saturate(140%);
    `
  },
  gold: {
    label: 'Signature gold',
    accent: '#ffc247',
    css: `
      background: linear-gradient(135deg, #ffe9a8 0%, #ffc247 42%, #e6a018 100%);
      border: 1px solid rgba(255,240,190,0.8);
      box-shadow: 0 22px 55px rgba(0,0,0,0.5), 0 0 32px rgba(255,194,71,0.42);
    `
  },
  purple: {
    label: 'Purple',
    accent: '#c48cff',
    css: `
      background: linear-gradient(135deg, #e2c2ff 0%, #b56cff 45%, #7b3ff2 100%);
      border: 1px solid rgba(240,220,255,0.65);
      box-shadow: 0 22px 55px rgba(0,0,0,0.5), 0 0 36px rgba(181,108,255,0.48);
    `
  },
  white: {
    label: 'White',
    accent: '#ffc247',
    css: `
      background: linear-gradient(180deg, #ffffff 0%, #eef1f5 100%);
      border: 1px solid rgba(255,255,255,0.92);
      box-shadow: 0 22px 55px rgba(0,0,0,0.5);
    `
  },
  'neon-gold': {
    label: 'Neon gold',
    accent: '#ffc247',
    css: `
      background: #0b0d11;
      border: 2px solid #ffc247;
      box-shadow: 0 0 0 1px rgba(255,194,71,0.35), 0 0 26px rgba(255,194,71,0.72), 0 0 70px rgba(255,194,71,0.32), inset 0 0 22px rgba(255,194,71,0.16);
    `
  },
  'neon-purple': {
    label: 'Neon purple',
    accent: '#c48cff',
    css: `
      background: #0c0a14;
      border: 2px solid #c48cff;
      box-shadow: 0 0 0 1px rgba(196,140,255,0.35), 0 0 28px rgba(181,108,255,0.78), 0 0 75px rgba(181,108,255,0.38), inset 0 0 22px rgba(181,108,255,0.18);
    `
  }
};

function buildHero(variantKey = 'glass') {
  const variant = HERO_VARIANTS[variantKey] || HERO_VARIANTS.glass;
  const shot = { left: 48, top: 66, width: 584 };
  shot.height = shot.width * (1436 / 2148);
  const lens = { left: -12, top: 356, width: 350, height: 156, pad: 10, radius: 24 };
  const ratio = {
    x: (heroMeta.panelRect.x - heroMeta.focusClip.x) / heroMeta.focusClip.width,
    y: (heroMeta.panelRect.y - heroMeta.focusClip.y) / heroMeta.focusClip.height,
    w: heroMeta.panelRect.width / heroMeta.focusClip.width,
    h: heroMeta.panelRect.height / heroMeta.focusClip.height
  };
  const mini = {
    x: shot.left + ratio.x * shot.width,
    y: shot.top + ratio.y * shot.height,
    w: ratio.w * shot.width,
    h: ratio.h * shot.height
  };
  const pad = 3;
  const source = { x: mini.x - pad, y: mini.y - pad, w: mini.w + pad * 2, h: mini.h + pad * 2 };
  const targetLeft = lens.left + 18;
  const targetRight = lens.left + lens.width - 18;
  const targetY = lens.top;
  const polygon = `${source.x + 4},${source.y + source.h} ${source.x + source.w - 4},${source.y + source.h} ${targetRight},${targetY} ${targetLeft},${targetY}`;

  return doc({
    w: 1280,
    h: 640,
    css: `
      .banner { position: relative; height: 100%; }
      .bLeft { position: absolute; left: 58px; top: 0; bottom: 0; width: 548px; display: flex; flex-direction: column; justify-content: center; }
      .bBrand { display: flex; align-items: center; gap: 16px; margin-bottom: 18px; }
      .bBrand .icon { width: 86px; height: 86px; }
      .bName { font-size: 18px; font-weight: 800; letter-spacing: 0.03em; }
      .bSub { font-size: 15px; font-weight: 700; color: #ffc247; margin-top: 1px; }
      h1 { margin: 0 0 12px; font-size: 56px; line-height: 1.02; letter-spacing: -0.03em; font-weight: 800; white-space: nowrap; }
      h1 .gold { display: block; }
      .bLead { margin: 0 0 20px; font-size: 20px; line-height: 1.34; color: #c8d5e2; max-width: 512px; }
      .bPills { display: flex; flex-wrap: wrap; gap: 10px; max-width: 530px; }
      .bFoot { margin-top: 18px; font-size: 13px; color: #8095a8; }
      .bRight { position: absolute; left: 590px; top: 0; width: 632px; height: 640px; }
      .shotWrap {
        position: absolute; left: ${shot.left}px; top: ${shot.top}px; width: ${shot.width}px;
        border-radius: 18px; overflow: hidden;
        border: 1px solid rgba(255,255,255,0.18);
        box-shadow: 0 26px 70px rgba(0,0,0,0.5);
        background: #101010;
      }
      .shotWrap img { display: block; width: 100%; height: auto; }
      .zoomSvg { position: absolute; left: 0; top: 0; width: 632px; height: 640px; overflow: visible; z-index: 2; pointer-events: none; }
      .lens {
        position: absolute; left: ${lens.left}px; top: ${lens.top}px;
        width: ${lens.width}px; height: ${lens.height}px;
        padding: ${lens.pad}px; box-sizing: border-box;
        border-radius: ${lens.radius}px;
        z-index: 3;
        ${variant.css}
      }
      .lens .cutout {
        display: block; width: 100%; height: 100%;
        border-radius: ${lens.radius}px;
        overflow: hidden;
        background: #1c1c1c;
      }
      .lens .cutout img { display: block; width: 100%; height: 100%; object-fit: fill; }
    `,
    body: `
      <div class="banner">
        <div class="bLeft">
          <div class="bBrand">
            <img class="icon" src="${img.icon}" alt="">
            <div>
              <div class="bName">CAPTURED PIECES</div>
              <div class="bSub">for lichess.org</div>
            </div>
          </div>
          <h1>Every captured piece,<br><span class="gold">in order.</span></h1>
          <p class="bLead">A compact captured-pieces tray for Lichess — red dot on the latest capture, gold / red material lead, compact and full modes.</p>
          <div class="bPills">
            <span class="pill"><span class="swatch reddot"></span>Latest capture</span>
            <span class="pill"><span class="swatch gold"></span>You lead</span>
            <span class="pill"><span class="swatch orange"></span>Opponent leads</span>
            <span class="pill"><span class="swatch blue"></span>Match Lichess theme</span>
            <span class="pill">Profile Elo (695)</span>
          </div>
          <div class="bFoot">Free &amp; open source · No tracking · Only the storage permission</div>
        </div>
        <div class="bRight">
          <div class="shotWrap">
            <img src="${img.heroGameFocus}" alt="">
          </div>
          <svg class="zoomSvg" viewBox="0 0 632 640" aria-hidden="true">
            <defs>
              <linearGradient id="zoomBeam" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stop-color="${variant.accent}" stop-opacity="0.20"/>
                <stop offset="1" stop-color="${variant.accent}" stop-opacity="0.02"/>
              </linearGradient>
            </defs>
            <polygon points="${polygon}" fill="url(#zoomBeam)"/>
            <line x1="${source.x + 4}" y1="${source.y + source.h}" x2="${targetLeft}" y2="${targetY}" stroke="${variant.accent}" stroke-opacity="0.72" stroke-width="1.6" stroke-dasharray="7 7" stroke-linecap="round"/>
            <line x1="${source.x + source.w - 4}" y1="${source.y + source.h}" x2="${targetRight}" y2="${targetY}" stroke="${variant.accent}" stroke-opacity="0.72" stroke-width="1.6" stroke-dasharray="7 7" stroke-linecap="round"/>
            <rect x="${source.x}" y="${source.y}" width="${source.w}" height="${source.h}" rx="8" fill="none" stroke="${variant.accent}" stroke-width="1.8" stroke-opacity="0.92"/>
            <rect x="${source.x - 2}" y="${source.y - 2}" width="${source.w + 4}" height="${source.h + 4}" rx="10" fill="none" stroke="${variant.accent}" stroke-width="5" stroke-opacity="0.16"/>
          </svg>
          <div class="lens">
            <div class="cutout"><img src="${img.heroPanel}" alt=""></div>
          </div>
        </div>
      </div>
    `
  });
}

function buildWideBanner({ w, h, titleSize, pad, iconSize }) {
  return doc({
    w,
    h,
    css: `
      .banner { height: 100%; padding: ${pad}px 58px; display: flex; align-items: center; gap: 46px; }
      .bLeft { flex: 1; min-width: 0; }
      .bBrand { display: flex; align-items: center; gap: 16px; margin-bottom: 18px; }
      .bBrand .icon { width: ${iconSize}px; height: ${iconSize}px; }
      .bName { font-size: 18px; font-weight: 800; letter-spacing: 0.03em; }
      .bSub { font-size: 15px; font-weight: 700; color: #ffc247; margin-top: 1px; }
      h1 { margin: 0 0 12px; font-size: ${titleSize}px; line-height: 1.02; letter-spacing: -0.03em; font-weight: 800; }
      h1 .gold { display: block; }
      .bLead { margin: 0 0 20px; font-size: 20px; line-height: 1.34; color: #c8d5e2; max-width: 560px; }
      .bPills { display: flex; flex-wrap: wrap; gap: 10px; max-width: 570px; }
      .bRight { flex: 0 0 48%; position: relative; padding-bottom: 28px; }
      .bRight .screen { border-radius: 18px; }
      .floatTray { position: absolute; left: -34px; bottom: -6px; padding: 10px 12px 12px; background: #f1f4f8; border-radius: 16px; box-shadow: 0 20px 50px rgba(0,0,0,0.48); border: 1px solid rgba(255,255,255,0.8); }
      .floatTray .lbl { font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.08em; color: #55677a; margin: 0 0 6px 3px; }
      .floatTray img { display: block; width: ${Math.round(w * 0.32)}px; }
      .bFoot { margin-top: 18px; font-size: 13px; color: #8095a8; }
    `,
    body: `
      <div class="banner">
        <div class="bLeft">
          <div class="bBrand">
            <img class="icon" src="${img.icon}" alt="">
            <div>
              <div class="bName">CAPTURED PIECES</div>
              <div class="bSub">for lichess.org</div>
            </div>
          </div>
          <h1>Every captured piece,<br><span class="gold">in order.</span></h1>
          <p class="bLead">A compact captured-pieces tray for Lichess — red dot on the latest capture, gold / red material lead, compact and full modes.</p>
          <div class="bPills">
            <span class="pill"><span class="swatch reddot"></span>Latest capture</span>
            <span class="pill"><span class="swatch gold"></span>You lead</span>
            <span class="pill"><span class="swatch orange"></span>Opponent leads</span>
            <span class="pill"><span class="swatch blue"></span>Match Lichess theme</span>
            <span class="pill">Profile Elo (695)</span>
          </div>
          <div class="bFoot">Free &amp; open source · No tracking · Only the storage permission</div>
        </div>
        <div class="bRight">
          <img class="screen" src="${img.game}" alt="">
          <div class="floatTray">
            <div class="lbl">Red dot = latest capture</div>
            <img src="${img.gamePanel}" alt="">
          </div>
        </div>
      </div>
    `
  });
}

async function main() {
  const browser = await chromium.launch({ executablePath, headless: true });
  try {
    // 300x300 store logo rendered from icons/icon.svg
    const logoSvg = fs.readFileSync(path.join(root, 'icons', 'icon.svg'), 'utf8');
    const logoPage = await browser.newPage({ viewport: { width: 300, height: 300 }, deviceScaleFactor: 1 });
    await logoPage.setContent(`<!doctype html><html><head><style>html,body{margin:0;background:transparent}svg{display:block;width:300px;height:300px}</style></head><body>${logoSvg}</body></html>`);
    await logoPage.screenshot({ path: path.join(storeDir, 'logo-300.png'), omitBackground: true });
    await logoPage.close();
    fs.copyFileSync(path.join(storeDir, 'logo-300.png'), path.join(root, 'docs', 'icon.png'));
    console.log('wrote store/logo-300.png and docs/icon.png');

    const chosenHero = process.env.HERO_STYLE || 'neon-purple';
    const outputs = [
      ['store/screenshot-1-1280x800.png', buildScreenshot1()],
      ['store/screenshot-2-1280x800.png', buildScreenshot2()],
      ['store/screenshot-3-1280x800.png', buildScreenshot3()],
      ['store/screenshot-4-1280x800.png', buildScreenshot4()],
      ['store/screenshot-5-1280x800.png', buildScreenshot5()],
      ['store/small-promo-440x280.png', buildSmallPromo()],
      ['store/large-promo-1400x560.png', buildWideBanner({ w: 1400, h: 560, titleSize: 56, pad: 40, iconSize: 78 })],
      ['docs/hero.png', buildHero(chosenHero)]
    ];
    if (process.env.HERO_OPTIONS) {
      fs.mkdirSync(path.join(root, 'docs', 'hero-options'), { recursive: true });
      for (const key of Object.keys(HERO_VARIANTS)) {
        outputs.push([`docs/hero-options/hero-${key}.png`, buildHero(key)]);
      }
    }

    const sizes = {
      'store/screenshot-1-1280x800.png': [1280, 800],
      'store/screenshot-2-1280x800.png': [1280, 800],
      'store/screenshot-3-1280x800.png': [1280, 800],
      'store/screenshot-4-1280x800.png': [1280, 800],
      'store/screenshot-5-1280x800.png': [1280, 800],
      'store/small-promo-440x280.png': [440, 280],
      'store/large-promo-1400x560.png': [1400, 560],
      'docs/hero.png': [1280, 640]
    };
    for (const key of Object.keys(HERO_VARIANTS)) {
      sizes[`docs/hero-options/hero-${key}.png`] = [1280, 640];
    }

    for (const [rel, html] of outputs) {
      const [width, height] = sizes[rel];
      const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
      await page.setContent(html, { waitUntil: 'load' });
      await page.evaluate(() => document.fonts.ready);
      const target = path.join(root, rel);
      await page.screenshot({ path: target });
      await page.close();
      console.log('wrote', rel);
    }
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
