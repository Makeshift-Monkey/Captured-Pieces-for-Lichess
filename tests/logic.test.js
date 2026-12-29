'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Logic = require('../src/logic.js');

const START = {
  pawn: 8,
  knight: 2,
  bishop: 2,
  rook: 2,
  queen: 1
};

function count(overrides) {
  return Object.assign({ pawn: 0, knight: 0, bishop: 0, rook: 0, queen: 0 }, overrides || {});
}

function position(white, black) {
  return { white: count(white), black: count(black) };
}

test('defaultInitial returns the standard material for both sides', () => {
  const initial = Logic.defaultInitial();
  assert.deepEqual(initial.white, START);
  assert.deepEqual(initial.black, START);
  assert.equal(initial.turn, 'white');
  // Returned objects are independent.
  initial.white.pawn = 0;
  assert.equal(Logic.defaultInitial().white.pawn, 8);
});

test('countsFromFen parses standard and custom positions', () => {
  const start = Logic.countsFromFen('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
  assert.deepEqual(start.white, START);
  assert.deepEqual(start.black, START);
  assert.equal(start.turn, 'white');

  const custom = Logic.countsFromFen('rnb1kbnr/pppp1ppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 2');
  assert.equal(custom.black.queen, 0);
  assert.equal(custom.black.pawn, 7);
  assert.equal(custom.white.pawn, 8);
  assert.equal(custom.turn, 'black');

  const promoted = Logic.countsFromFen('4k3/8/8/8/8/8/8/QQQQK3 w - - 0 1');
  assert.equal(promoted.white.queen, 4);
  assert.equal(promoted.black.pawn, 0);
  assert.equal(promoted.white.pawn, 0);
});

test('countsFromFen rejects malformed FENs', () => {
  assert.equal(Logic.countsFromFen(''), null);
  assert.equal(Logic.countsFromFen(null), null);
  assert.equal(Logic.countsFromFen('8/8/8/8/8/8/8/8'), null);
});

test('countPieces counts classes and ignores kings and ghosts', () => {
  const pieces = [
    'white pawn',
    'white pawn',
    'black knight',
    'black king',
    'white queen extra-class',
    'ghost',
    'ghost black pawn',
    'monster'
  ];
  const counts = Logic.countPieces(pieces);
  assert.deepEqual(counts.white, count({ pawn: 2, queen: 1 }));
  assert.deepEqual(counts.black, count({ knight: 1 }));
  assert.deepEqual(Logic.countPieces([{ className: 'black rook' }]).black, count({ rook: 1 }));
});

test('promotionsFromSan detects promotions, annotations and underpromotions', () => {
  const moves = [
    'e4', // 0 white
    'd5', // 1 black
    'exd5', // 2 white
    'c6', // 3 black
    'dxc6', // 4 white
    'bxc6', // 5 black
    'Nf3', // 6 white
    'cxd1=Q+!' // 7 black -> queen
  ];
  const promoted = Logic.promotionsFromSan(moves);
  assert.deepEqual(promoted.white, count());
  assert.deepEqual(promoted.black, count({ queen: 1 }));

  const white = Logic.promotionsFromSan(['e4', 'a6', 'e5', 'a5', 'e6', 'a4', 'exd7+', 'a3', 'dxc8=N']);
  assert.deepEqual(white.white, count({ knight: 1 }));
  assert.deepEqual(white.black, count());

  const oldStyle = Logic.promotionsFromSan(['a4', 'h5', 'a5', 'h4', 'a6', 'h3', 'axb7', 'hxg2', 'bxa8R']);
  assert.deepEqual(oldStyle.white, count({ rook: 1 }));

  const blackToMove = Logic.promotionsFromSan(['e1=Q', 'a1=R'], 'black');
  assert.deepEqual(blackToMove.black, count({ queen: 1 }));
  assert.deepEqual(blackToMove.white, count({ rook: 1 }));
});

test('promotionsFromSan ignores ordinary moves that end on the first rank', () => {
  const promoted = Logic.promotionsFromSan(['Qa1', 'Rb8', 'Nc1', 'Kd8', 'e8', 'Qh1+']);
  assert.deepEqual(promoted.white, count());
  assert.deepEqual(promoted.black, count());
});

test('no captures at the starting position', () => {
  const initial = Logic.defaultInitial();
  const result = Logic.computeCaptures({ initial, current: initial, promoted: null });
  assert.equal(result.byWhite.total, 0);
  assert.equal(result.byBlack.total, 0);
  assert.equal(result.diff, 0);
  assert.equal(result.leader, null);
  assert.equal(result.hasCaptures, false);
  assert.equal(result.hasSurplus, false);
  assert.equal(Logic.formatLead(result), 'Material even');
});

test('White wins a pawn: 1.e4 d5 2.exd5', () => {
  const initial = Logic.defaultInitial();
  const current = position(
    { pawn: 8, knight: 2, bishop: 2, rook: 2, queen: 1 },
    { pawn: 7, knight: 2, bishop: 2, rook: 2, queen: 1 }
  );
  const result = Logic.computeCaptures({ initial, current, promoted: null });
  assert.equal(result.byWhite.roles.pawn, 1);
  assert.equal(result.byWhite.roles.knight, 0);
  assert.equal(result.byBlack.total, 0);
  assert.equal(result.diff, 1);
  assert.equal(result.leader, 'white');
  assert.deepEqual(result.surplus.byWhite, count({ pawn: 1 }));
  assert.deepEqual(result.surplus.byBlack, count());
  assert.equal(result.hasSurplus, true);
  assert.equal(Logic.formatLead(result), 'White +1');
});

test('equal pawn trade shows both captures but no surplus or lead', () => {
  const initial = Logic.defaultInitial();
  const current = position(
    { pawn: 7, knight: 2, bishop: 2, rook: 2, queen: 1 },
    { pawn: 7, knight: 2, bishop: 2, rook: 2, queen: 1 }
  );
  const result = Logic.computeCaptures({ initial, current });
  assert.equal(result.byWhite.roles.pawn, 1);
  assert.equal(result.byBlack.roles.pawn, 1);
  assert.equal(result.diff, 0);
  assert.equal(result.leader, null);
  assert.equal(result.hasCaptures, true);
  assert.equal(result.hasSurplus, false);
  assert.equal(result.surplus.total, 0);
});

test('mixed captures highlight per-role surplus and total material lead', () => {
  const initial = Logic.defaultInitial();
  // White captured 3 pawns + 1 knight. Black captured 1 pawn + 1 bishop.
  const current = position(
    { pawn: 7, knight: 2, bishop: 1, rook: 2, queen: 1 },
    { pawn: 5, knight: 1, bishop: 2, rook: 2, queen: 1 }
  );
  const result = Logic.computeCaptures({ initial, current });

  assert.deepEqual(result.byWhite.roles, count({ pawn: 3, knight: 1 }));
  assert.deepEqual(result.byBlack.roles, count({ pawn: 1, bishop: 1 }));
  assert.equal(result.byWhite.points, 6);
  assert.equal(result.byBlack.points, 4);
  assert.equal(result.diff, 2);
  assert.equal(result.leader, 'white');
  assert.equal(result.advantage, 2);

  // Surplus is per role: 3-1 = 2 pawns for White, 1 knight for White; 1 bishop for Black.
  assert.deepEqual(result.surplus.byWhite, count({ pawn: 2, knight: 1 }));
  assert.deepEqual(result.surplus.byBlack, count({ bishop: 1 }));
  assert.equal(result.surplus.total, 4);
  assert.equal(
    result.byWhite.points - result.byBlack.points,
    result.surplus.byWhite.pawn * 1 +
      result.surplus.byWhite.knight * 3 -
      (result.surplus.byBlack.bishop * 3)
  );
  assert.equal(Logic.formatLead(result), 'White +2');
});

test('equal material with different piece types still highlights both sides', () => {
  const initial = Logic.defaultInitial();
  // White captured a rook (5). Black captured a bishop (3) and a knight (3): Black +1.
  const current = position(
    { pawn: 8, knight: 1, bishop: 1, rook: 2, queen: 1 },
    { pawn: 8, knight: 2, bishop: 2, rook: 1, queen: 1 }
  );
  const result = Logic.computeCaptures({ initial, current });
  assert.equal(result.diff, -1);
  assert.equal(result.leader, 'black');
  assert.deepEqual(result.surplus.byWhite, count({ rook: 1 }));
  assert.deepEqual(result.surplus.byBlack, count({ bishop: 1, knight: 1 }));

  // Rook (5) versus bishop + knight + pawn (7) etc. — construct an exactly even
  // but structurally unequal trade: White took a rook (5); Black took a bishop + 2 pawns (5).
  const even = position(
    { pawn: 6, knight: 2, bishop: 1, rook: 2, queen: 1 },
    { pawn: 8, knight: 2, bishop: 2, rook: 1, queen: 1 }
  );
  const evenResult = Logic.computeCaptures({ initial, current: even });
  assert.equal(evenResult.diff, 0);
  assert.equal(evenResult.leader, null);
  assert.equal(evenResult.hasSurplus, true);
  assert.equal(Logic.formatLead(evenResult), 'Material even');
  assert.deepEqual(evenResult.surplus.byWhite, count({ rook: 1 }));
  assert.deepEqual(evenResult.surplus.byBlack, count({ pawn: 2, bishop: 1 }));
});

test('promoted queen that is later captured counts as a queen, not a pawn', () => {
  const initial = Logic.defaultInitial();
  const current = position(
    { pawn: 7, knight: 2, bishop: 2, rook: 2, queen: 0 },
    { pawn: 7, knight: 2, bishop: 2, rook: 2, queen: 1 }
  );
  const promoted = Logic.promotionsFromSan([
    'a4', 'h5', 'a5', 'h4', 'a6', 'h3', 'axb7', 'hxg2', 'bxa8=Q', 'gxh1=Q', 'Qxh1'
  ]);
  assert.deepEqual(promoted.white, count({ queen: 1 }));
  assert.deepEqual(promoted.black, count({ queen: 1 }));

  const result = Logic.computeCaptures({ initial, current, promoted });
  // White's original queen and promoted queen: both captured. No pawn was captured.
  assert.equal(result.byBlack.roles.queen, 2);
  assert.equal(result.byBlack.roles.pawn, 0);
  // Black's original queen survives; Black's promoted queen was captured.
  assert.equal(result.byWhite.roles.queen, 1);
  assert.equal(result.byWhite.roles.pawn, 0);
  // Black is up one queen: 18 points for Black versus 9 for White.
  assert.equal(result.byWhite.points, 9);
  assert.equal(result.byBlack.points, 18);
  assert.equal(result.diff, -9);
});

test('a surviving promoted queen does not register as a capture', () => {
  const initial = Logic.defaultInitial();
  const current = position(
    { pawn: 7, knight: 2, bishop: 2, rook: 2, queen: 2 },
    { pawn: 8, knight: 2, bishop: 2, rook: 2, queen: 1 }
  );
  const promoted = Logic.promotionsFromSan(['a4', 'h5', 'a5', 'h4', 'a6', 'h3', 'axb7', 'hxg2', 'bxa8=Q']);
  const result = Logic.computeCaptures({ initial, current, promoted: { white: count({ queen: 1 }), black: count() } });
  assert.equal(result.byBlack.roles.queen, 0);
  assert.equal(result.byBlack.roles.pawn, 0);
  assert.equal(result.byWhite.total, 0);
});

test('underpromotion to a knight is handled exactly like any other promotion', () => {
  const initial = Logic.defaultInitial();
  const current = position(
    { pawn: 7, knight: 3, bishop: 2, rook: 2, queen: 1 },
    { pawn: 8, knight: 2, bishop: 2, rook: 2, queen: 1 }
  );
  const promoted = Logic.promotionsFromSan([
    'a4', 'h5', 'a5', 'h4', 'a6', 'h3', 'axb7', 'hxg2', 'bxa8=N'
  ]);
  assert.deepEqual(promoted.white, count({ knight: 1 }));
  const result = Logic.computeCaptures({ initial, current, promoted });
  assert.equal(result.byBlack.total, 0);
  assert.equal(result.byWhite.total, 0);
});

test('custom FEN starting material is respected', () => {
  // Black starts without its queen and with one fewer pawn.
  const initial = Logic.countsFromFen('rnb1kbnr/pppp1ppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
  const current = {
    white: count({ pawn: 8, knight: 2, bishop: 2, rook: 2, queen: 1 }),
    black: count({ pawn: 6, knight: 2, bishop: 2, rook: 2, queen: 0 })
  };
  const result = Logic.computeCaptures({ initial, current });
  // Only the second missing black pawn counts as captured; the queen was absent initially.
  assert.equal(result.byWhite.roles.pawn, 1);
  assert.equal(result.byWhite.roles.queen, 0);
  assert.equal(result.diff, 1);
});

test('inconsistent boards are clamped instead of producing negative captures', () => {
  const initial = Logic.defaultInitial();
  const current = position(
    { pawn: 9, knight: 2, bishop: 2, rook: 2, queen: 1 },
    { pawn: 7, knight: 2, bishop: 2, rook: 2, queen: 1 }
  );
  const result = Logic.computeCaptures({ initial, current });
  assert.equal(result.byBlack.roles.pawn, 0);
  assert.equal(result.byWhite.roles.pawn, 1);
  assert.ok(Object.values(result.byWhite.roles).every((value) => value >= 0));
  assert.ok(Object.values(result.byBlack.roles).every((value) => value >= 0));
});

test('selectActiveLine keeps only ancestors of the active tree path', () => {
  const entries = [
    { p: '.>', san: 'e4' },
    { p: '.>aP', san: 'e5' },
    { p: '.>aP)8', san: 'Nf3' },
    { p: '.>aP)8VF', san: 'Nc6' },
    { p: '.>aP)8WOb', san: 'Bc4' }, // sibling after variation
    { p: '.>aP)8WObX', san: 'Bc5' }
  ];
  assert.deepEqual(Logic.selectActiveLine(entries, '.>aP)8WObX'), ['e4', 'e5', 'Nf3', 'Bc4', 'Bc5']);
  assert.deepEqual(Logic.selectActiveLine(entries, '.>aP)8VF'), ['e4', 'e5', 'Nf3', 'Nc6']);
  assert.deepEqual(Logic.selectActiveLine(entries, ''), []);
  assert.deepEqual(Logic.selectActiveLine([], '.>'), []);
});

test('formatLead reports the leading colour or an even score', () => {
  assert.equal(Logic.formatLead({ diff: 0 }), 'Material even');
  assert.equal(Logic.formatLead({ diff: 2 }), 'White +2');
  assert.equal(Logic.formatLead({ diff: -7 }), 'Black +7');
});

/* ---------------------------------------------------------------------- */
/* FEN board + SAN replay + chronological rows                             */
/* ---------------------------------------------------------------------- */

test('parseFen builds a playable board with kings and turn', () => {
  const start = Logic.defaultPosition();
  assert.equal(start.turn, 'white');
  assert.deepEqual(start.board.e1, { color: 'white', role: 'king' });
  assert.deepEqual(start.board.e8, { color: 'black', role: 'king' });
  assert.deepEqual(start.board.d1, { color: 'white', role: 'queen' });
  assert.deepEqual(start.board.a7, { color: 'black', role: 'pawn' });
  assert.deepEqual(start.board.a2, { color: 'white', role: 'pawn' });
  assert.equal(start.board.e4, undefined);
  assert.deepEqual(start.counts, Logic.defaultInitial());

  const custom = Logic.parseFen('4k3/8/8/8/8/8/8/4K2q b - - 0 1');
  assert.equal(custom.turn, 'black');
  assert.deepEqual(custom.board.h1, { color: 'black', role: 'queen' });
  assert.deepEqual(Logic.parseFen('4k3/8/8/8/8/8/8/4K2q'), Logic.parseFen('4k3/8/8/8/8/8/8/4K2q w - - 0 1'));
  assert.equal(Logic.parseFen('4k3/8/8/8/8/8/8/8 w - - 0 1'), null);
  assert.equal(Logic.parseFen('4k3/9/8/8/8/8/8/4K3 w - - 0 1'), null);
});

test('replayCaptures returns captures in chronological order', () => {
  const replay = Logic.replayCaptures(['e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qxa2']);
  assert.equal(replay.ok, true);
  assert.deepEqual(replay.captures, [
    { side: 'white', color: 'black', role: 'pawn', ply: 3 },
    { side: 'black', color: 'white', role: 'pawn', ply: 4 },
    { side: 'black', color: 'white', role: 'pawn', ply: 6 }
  ]);
  assert.equal(replay.board.d5, undefined);
  assert.deepEqual(replay.board.a2, { color: 'black', role: 'queen' });
  assert.deepEqual(replay.board.a1, { color: 'white', role: 'rook' });
  // Qxa2 was Black's third move, so it is White to move next.
  assert.equal(replay.turn, 'white');
});

test('replayCaptures handles piece captures and check/mate punctuation', () => {
  const mate = Logic.replayCaptures(['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qxf7#']);
  assert.equal(mate.ok, true);
  assert.deepEqual(mate.captures, [{ side: 'white', color: 'black', role: 'pawn', ply: 7 }]);
  assert.equal(mate.board.f7.role, 'queen');
  assert.equal(mate.board.f7.color, 'white');

  const exchange = Logic.replayCaptures(['e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qe5+', 'Nf3', 'Qxc3']);
  assert.equal(exchange.ok, true);
  assert.deepEqual(exchange.captures, [
    { side: 'white', color: 'black', role: 'pawn', ply: 3 },
    { side: 'black', color: 'white', role: 'pawn', ply: 4 },
    { side: 'black', color: 'white', role: 'knight', ply: 8 }
  ]);
});

test('replayCaptures handles castling for both sides', () => {
  const replay = Logic.replayCaptures([
    'e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'O-O', 'Nf6', 'd3', 'O-O'
  ]);
  assert.equal(replay.ok, true);
  assert.deepEqual(replay.captures, []);
  assert.deepEqual(replay.board.g1, { color: 'white', role: 'king' });
  assert.deepEqual(replay.board.f1, { color: 'white', role: 'rook' });
  assert.equal(replay.board.e1, undefined);
  assert.equal(replay.board.h1, undefined);
  assert.deepEqual(replay.board.g8, { color: 'black', role: 'king' });
  assert.deepEqual(replay.board.f8, { color: 'black', role: 'rook' });
  assert.equal(replay.board.e8, undefined);
  assert.equal(replay.board.h8, undefined);
});

test('replayCaptures handles queenside castling', () => {
  const replay = Logic.replayCaptures([
    'd4', 'd5', 'Nc3', 'Nc6', 'Bf4', 'Bf5', 'Qd2', 'Qd7', 'O-O-O', 'O-O-O'
  ]);
  assert.equal(replay.ok, true);
  assert.deepEqual(replay.board.c1, { color: 'white', role: 'king' });
  assert.deepEqual(replay.board.d1, { color: 'white', role: 'rook' });
  assert.deepEqual(replay.board.c8, { color: 'black', role: 'king' });
  assert.deepEqual(replay.board.d8, { color: 'black', role: 'rook' });
});

test('replayCaptures handles en passant, with or without an e.p. suffix', () => {
  for (const san of ['exd6', 'exd6 e.p.']) {
    const replay = Logic.replayCaptures(['e4', 'a6', 'e5', 'd5', san]);
    assert.equal(replay.ok, true);
    assert.deepEqual(replay.captures, [{ side: 'white', color: 'black', role: 'pawn', ply: 5 }]);
    assert.deepEqual(replay.board.d6, { color: 'white', role: 'pawn' });
    assert.equal(replay.board.d5, undefined);
    assert.equal(replay.board.e5, undefined);
  }

  const recapture = Logic.replayCaptures(['e4', 'a6', 'e5', 'd5', 'exd6', 'Qxd6']);
  assert.equal(recapture.ok, true);
  assert.deepEqual(recapture.captures, [
    { side: 'white', color: 'black', role: 'pawn', ply: 5 },
    { side: 'black', color: 'white', role: 'pawn', ply: 6 }
  ]);
});

test('replayCaptures handles promotion and a promoted piece being captured', () => {
  const promoted = Logic.replayCaptures(
    ['axb8=Q+', 'Kd7', 'Qxh2'],
    '1r2k3/P7/8/8/8/8/7r/4K3 w - - 0 1'
  );
  assert.equal(promoted.ok, true);
  // Promotion itself is not a capture; the rook on b8 is.
  assert.deepEqual(promoted.captures, [
    { side: 'white', color: 'black', role: 'rook', ply: 1 },
    { side: 'white', color: 'black', role: 'rook', ply: 3 }
  ]);
  assert.deepEqual(promoted.board.h2, { color: 'white', role: 'queen' });
  assert.equal(promoted.board.b8, undefined);
  assert.equal(promoted.board.a7, undefined);

  // White promotes on a8, Black's bishop on h1 captures that new queen.
  const capturedPromotion = Logic.replayCaptures(
    ['a8=Q+', 'Bxa8'],
    '4k3/P7/8/8/8/8/8/4K2b w - - 0 1'
  );
  assert.equal(capturedPromotion.ok, true);
  assert.deepEqual(capturedPromotion.captures, [
    { side: 'black', color: 'white', role: 'queen', ply: 2 }
  ]);
  assert.deepEqual(capturedPromotion.board.a8, { color: 'black', role: 'bishop' });
  assert.equal(capturedPromotion.board.a7, undefined);
});

test('replayCaptures records capture details for hover highlighting', () => {
  const replay = Logic.replayCaptures(['e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qxa2', 'Nxa2']);
  assert.equal(replay.ok, true);
  assert.equal(replay.captureDetails.length, replay.captures.length);

  const pawnCapture = replay.captureDetails[0];
  assert.equal(pawnCapture.ply, 3);
  assert.equal(pawnCapture.capturedSquare, 'd5');
  assert.equal(pawnCapture.toSquare, 'd5');
  assert.equal(pawnCapture.fromSquare, 'e4');
  assert.equal(pawnCapture.capturerColor, 'white');
  assert.equal(pawnCapture.capturerRole, 'pawn');
  assert.equal(pawnCapture.capturerAlive, false);
  assert.equal(pawnCapture.capturerCapturedPly, 4);

  const recapture = replay.captureDetails[1];
  assert.equal(recapture.ply, 4);
  assert.equal(recapture.capturerColor, 'black');
  assert.equal(recapture.capturerRole, 'queen');
  assert.equal(recapture.capturerAlive, false);
  assert.equal(recapture.capturerCapturedPly, 7);

  const finalCapture = replay.captureDetails[3];
  assert.equal(finalCapture.ply, 7);
  assert.equal(finalCapture.capturedSquare, 'a2');
  assert.equal(finalCapture.fromSquare, 'c3');
  assert.equal(finalCapture.capturerRole, 'knight');
  assert.equal(finalCapture.capturerAlive, true);
  assert.equal(finalCapture.capturerSquare, 'a2');

  const ep = Logic.replayCaptures(['e4', 'a6', 'e5', 'd5', 'exd6', 'Qxd6']);
  assert.equal(ep.captureDetails[0].capturedSquare, 'd5');
  assert.equal(ep.captureDetails[0].toSquare, 'd6');
});

test('replayCaptures handles underpromotion without inventing a capture', () => {
  const replay = Logic.replayCaptures(['a8=N'], '4k3/P7/8/8/8/8/8/4K3 w - - 0 1');
  assert.equal(replay.ok, true);
  assert.deepEqual(replay.captures, []);
  assert.deepEqual(replay.board.a8, { color: 'white', role: 'knight' });
});

test('replayCaptures resolves disambiguation and pinned pieces', () => {
  const replay = Logic.replayCaptures([
    'e4', 'e5', 'Nf3', 'Nc6', 'Nc3', 'Nf6', 'd3', 'd5', 'Nb1', 'Be7', 'Nbd2', 'O-O'
  ]);
  assert.equal(replay.ok, true);
  assert.deepEqual(replay.captures, []);
  assert.deepEqual(replay.board.d2, { color: 'white', role: 'knight' });
  assert.deepEqual(replay.board.f3, { color: 'white', role: 'knight' });
  assert.deepEqual(replay.board.b1, undefined);
  assert.deepEqual(replay.board.g8, { color: 'black', role: 'king' });

  // Black to move from a custom FEN: exd1=Q+ captures a rook and promotes.
  const blackPromotion = Logic.replayCaptures(
    ['exd1=Q+'],
    '3rk3/8/8/8/8/8/4p3/3RK3 b - - 0 1'
  );
  assert.equal(blackPromotion.ok, true);
  assert.deepEqual(blackPromotion.captures, [
    { side: 'black', color: 'white', role: 'rook', ply: 1 }
  ]);
  assert.deepEqual(blackPromotion.board.d1, { color: 'black', role: 'queen' });
  assert.equal(blackPromotion.turn, 'white');
});

test('replayCaptures reports the ply when a SAN line cannot be replayed', () => {
  const replay = Logic.replayCaptures(['e4', 'e5', 'Qh5', 'Nc6', 'Qxf7', 'not-a-move']);
  assert.equal(replay.ok, false);
  assert.equal(replay.ply, 6);
  assert.equal(replay.captures.length, 1);
  assert.match(replay.reason, /unrecognised-san/);
});

/* ---------------------------------------------------------------------- */
/* buildCaptureRows: chronology, latest markers, surplus markers           */
/* ---------------------------------------------------------------------- */

function mixedResult() {
  const initial = Logic.defaultInitial();
  // White captured 3 pawns + 1 knight; Black captured 1 pawn + 1 bishop.
  const current = position(
    { pawn: 7, knight: 2, bishop: 1, rook: 2, queen: 1 },
    { pawn: 5, knight: 1, bishop: 2, rook: 2, queen: 1 }
  );
  return Logic.computeCaptures({ initial, current });
}

function mixedCaptures() {
  return [
    { side: 'white', role: 'pawn', ply: 3 },
    { side: 'black', role: 'pawn', ply: 4 },
    { side: 'white', role: 'pawn', ply: 7 },
    { side: 'white', role: 'knight', ply: 9 },
    { side: 'white', role: 'pawn', ply: 12 },
    { side: 'black', role: 'bishop', ply: 13 }
  ];
}

test('buildCaptureRows keeps capture order and marks the right pieces', () => {
  const result = mixedResult();
  const display = Logic.buildCaptureRows(result, mixedCaptures(), { newestOnRight: true });
  assert.equal(display.newestOnRight, true);
  assert.equal(display.hasLatest, true);

  const white = display.rows.white;
  const black = display.rows.black;

  assert.deepEqual(
    white.map((p) => [p.role, p.ply, p.order, p.surplus, p.latest, p.lastMove]),
    [
      ['pawn', 3, 1, false, false, false],
      ['pawn', 7, 2, true, false, false],
      ['knight', 9, 3, true, false, false],
      ['pawn', 12, 4, true, true, false]
    ]
  );
  assert.deepEqual(
    black.map((p) => [p.role, p.ply, p.order, p.surplus, p.latest, p.lastMove]),
    [
      ['pawn', 4, 1, false, false, false],
      ['bishop', 13, 2, true, true, true]
    ]
  );
  // Captured piece colour is the opposite of the capturing side.
  assert.ok(white.every((p) => p.color === 'black'));
  assert.ok(black.every((p) => p.color === 'white'));
});

test('buildCaptureRows newestOnRight=false prefers the left side', () => {
  const result = mixedResult();
  const display = Logic.buildCaptureRows(result, mixedCaptures(), { newestOnRight: false });
  assert.equal(display.newestOnRight, false);

  assert.deepEqual(
    display.rows.white.map((p) => [p.role, p.ply, p.latest, p.lastMove]),
    [
      ['pawn', 12, true, false],
      ['knight', 9, false, false],
      ['pawn', 7, false, false],
      ['pawn', 3, false, false]
    ]
  );
  assert.deepEqual(
    display.rows.black.map((p) => [p.role, p.ply, p.latest, p.lastMove]),
    [
      ['bishop', 13, true, true],
      ['pawn', 4, false, false]
    ]
  );
  // Order is per side, so the newest piece still has the highest ordinal.
  assert.equal(display.rows.white[0].order, 4);
  assert.equal(display.rows.black[0].order, 2);
});

test('buildCaptureRows marks only the newest piece when a side has one capture', () => {
  const result = mixedResult();
  const display = Logic.buildCaptureRows(
    result,
    [
      { side: 'black', role: 'bishop', ply: 2 },
      { side: 'white', role: 'pawn', ply: 3 },
      { side: 'white', role: 'pawn', ply: 4 },
      { side: 'white', role: 'knights', ply: 5 }, // ignored invalid role
      { side: 'white', role: 'knight', ply: 6 },
      { side: 'white', role: 'pawn', ply: 7 },
      { side: 'black', role: 'pawn', ply: 8 }
    ],
    { newestOnRight: true }
  );
  assert.equal(display.hasLatest, true);
  assert.equal(display.rows.black.length, 2);
  assert.equal(display.rows.black[1].role, 'pawn');
  assert.equal(display.rows.black[1].latest, true);
  assert.equal(display.rows.black[1].lastMove, true);
  assert.equal(display.rows.black[0].latest, false);
});

test('buildCaptureRows falls back safely when replay data is unavailable', () => {
  const result = mixedResult();
  const display = Logic.buildCaptureRows(result, null, { newestOnRight: true });
  assert.equal(display.hasLatest, false);

  const white = display.rows.white;
  const black = display.rows.black;
  assert.equal(white.length, 4);
  assert.equal(black.length, 2);
  assert.ok(white.every((p) => p.inferred && !p.latest && !p.lastMove));
  assert.ok(black.every((p) => p.inferred && !p.latest && !p.lastMove));

  // Totals still agree with the authoritative summary.
  for (const role of Logic.ROLES) {
    assert.equal(white.filter((p) => p.role === role).length, result.byWhite.roles[role]);
    assert.equal(black.filter((p) => p.role === role).length, result.byBlack.roles[role]);
    // Surplus count still matches, on the most recent occurrences.
    assert.equal(
      white.filter((p) => p.role === role && p.surplus).length,
      result.surplus.byWhite[role]
    );
    assert.equal(
      black.filter((p) => p.role === role && p.surplus).length,
      result.surplus.byBlack[role]
    );
  }
});

test('buildCaptureRows reconciles partial replay data without inventing a latest flag', () => {
  const result = mixedResult();
  // Replay only knows the last three captures.
  const partial = [
    { side: 'white', role: 'knight', ply: 9 },
    { side: 'white', role: 'pawn', ply: 12 },
    { side: 'black', role: 'bishop', ply: 13 }
  ];
  const display = Logic.buildCaptureRows(result, partial, { newestOnRight: true });
  assert.equal(display.rows.white.length, 4);
  assert.equal(display.rows.black.length, 2);

  const white = display.rows.white;
  const black = display.rows.black;
  // Three unknown older pieces were prepended (2 white pawns, 1 black pawn).
  assert.equal(white.filter((p) => p.inferred).length, 2);
  assert.equal(black.filter((p) => p.inferred).length, 1);
  assert.equal(white[0].inferred, true);
  assert.equal(black[0].inferred, true);

  // Known captures keep their chronology and latest markers.
  assert.equal(white[2].role, 'knight');
  assert.equal(white[2].ply, 9);
  assert.equal(white[3].role, 'pawn');
  assert.equal(white[3].ply, 12);
  assert.equal(white[3].latest, true);
  assert.equal(white[3].lastMove, false);
  assert.equal(black[1].role, 'bishop');
  assert.equal(black[1].latest, true);
  assert.equal(black[1].lastMove, true);
  assert.equal(display.hasLatest, true);

  // No piece is marked as "new" when its order is unknown.
  assert.ok(white.filter((p) => p.inferred).every((p) => p.order <= 2));
});

test('buildCaptureRows drops excess old replay entries to agree with the summary', () => {
  const result = mixedResult();
  const extra = [
    { side: 'white', role: 'pawn', ply: 1 }, // extra white pawn; summary says 3
    ...mixedCaptures()
  ];
  const display = Logic.buildCaptureRows(result, extra, { newestOnRight: true });
  const white = display.rows.white;
  assert.equal(white.length, 4);
  assert.equal(white.filter((p) => p.role === 'pawn').length, 3);
  assert.deepEqual(white.map((p) => p.ply), [3, 7, 9, 12]);
  assert.deepEqual(white.map((p) => p.role), ['pawn', 'pawn', 'knight', 'pawn']);
  assert.equal(white[white.length - 1].latest, true);
});

/* ---------------------------------------------------------------------- */
/* advantageFor: colour coding from the player's perspective               */
/* ---------------------------------------------------------------------- */

test('advantageFor is gold/player when our side leads and red/enemy when the opponent leads', () => {
  // White is ahead by 3. If we are White it is our lead; if we are Black it is the opponent's.
  assert.deepEqual(Logic.advantageFor({ diff: 3 }, 'white'), {
    playerColor: 'white',
    opponentColor: 'black',
    relation: 'player',
    leadColor: 'white',
    playerDiff: 3,
    advantage: 3,
    badge: '+3'
  });
  assert.deepEqual(Logic.advantageFor({ diff: 3 }, 'black'), {
    playerColor: 'black',
    opponentColor: 'white',
    relation: 'enemy',
    leadColor: 'white',
    playerDiff: -3,
    advantage: 3,
    badge: '+3'
  });

  // Black is ahead by 2. If we are Black it is our lead; if we are White it is the opponent's.
  assert.equal(Logic.advantageFor({ diff: -2 }, 'black').relation, 'player');
  assert.equal(Logic.advantageFor({ diff: -2 }, 'black').leadColor, 'black');
  assert.equal(Logic.advantageFor({ diff: -2 }, 'black').badge, '+2');
  assert.equal(Logic.advantageFor({ diff: -2 }, 'white').relation, 'enemy');
  assert.equal(Logic.advantageFor({ diff: -2 }, 'white').leadColor, 'black');
  assert.equal(Logic.advantageFor({ diff: -2 }, 'white').playerDiff, -2);
});

test('advantageFor is neutral when material is level, even with structural surplus pieces', () => {
  const even = Logic.advantageFor({ diff: 0 }, 'white');
  assert.equal(even.relation, 'even');
  assert.equal(even.leadColor, null);
  assert.equal(even.advantage, 0);
  assert.equal(even.badge, '=');
  assert.equal(even.playerDiff, 0);
  assert.equal(Logic.advantageFor({ diff: 0 }, 'black').relation, 'even');
  // Invalid/missing input defaults safely to White/even.
  assert.equal(Logic.advantageFor(null, 'bogus').relation, 'even');
  assert.equal(Logic.advantageFor(null, 'bogus').playerColor, 'white');
});

test('buildCaptureRows groups pieces by type in Chess.com order', () => {
  const initial = Logic.defaultInitial();
  const current = {
    white: { pawn: 7, knight: 2, bishop: 2, rook: 2, queen: 1 },
    black: { pawn: 6, knight: 1, bishop: 1, rook: 1, queen: 0 }
  };
  const result = Logic.computeCaptures({ initial, current });
  const captures = [
    { side: 'white', role: 'queen', ply: 1 },
    { side: 'white', role: 'bishop', ply: 2 },
    { side: 'white', role: 'knight', ply: 3 },
    { side: 'white', role: 'pawn', ply: 4 },
    { side: 'white', role: 'rook', ply: 5 },
    { side: 'white', role: 'pawn', ply: 7 },
    { side: 'black', role: 'pawn', ply: 8 }
  ];
  const grouped = Logic.buildCaptureRows(result, captures, {
    newestOnRight: true,
    pieceOrder: 'chesscom'
  });
  assert.deepEqual(
    grouped.rows.white.map((p) => [p.role, p.ply]),
    [
      ['pawn', 4],
      ['pawn', 7],
      ['bishop', 2],
      ['knight', 3],
      ['rook', 5],
      ['queen', 1]
    ]
  );
  assert.equal(grouped.pieceOrder, 'chesscom');
  assert.deepEqual(
    grouped.rows.black.map((p) => p.role),
    ['pawn']
  );

  // Reversed order stays reversed inside each type group.
  const newestLeft = Logic.buildCaptureRows(result, captures, {
    newestOnRight: false,
    pieceOrder: 'chesscom'
  });
  assert.deepEqual(
    newestLeft.rows.white.filter((p) => p.role === 'pawn').map((p) => p.ply),
    [7, 4]
  );
  assert.deepEqual(
    newestLeft.rows.white.map((p) => p.role),
    ['pawn', 'pawn', 'bishop', 'knight', 'rook', 'queen']
  );

  // Default remains chronological.
  const chrono = Logic.buildCaptureRows(result, captures, { newestOnRight: true });
  assert.deepEqual(
    chrono.rows.white.map((p) => p.role),
    ['queen', 'bishop', 'knight', 'pawn', 'rook', 'pawn']
  );
});
