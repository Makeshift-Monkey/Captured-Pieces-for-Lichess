/*
 * Captured Pieces for Lichess — pure chess/capture logic.
 *
 * Loaded as a classic content script (exposes globalThis.LCPLogic) and also
 * usable from Node tests through module.exports. No DOM or browser APIs here.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.LCPLogic = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const ROLES = Object.freeze(['pawn', 'knight', 'bishop', 'rook', 'queen']);
  // Chess.com groups captured pieces by type, with same-value minor pieces
  // ordered bishop before knight (matching its captured-pieces row).
  const CHESSCOM_ROLE_ORDER = Object.freeze(['pawn', 'bishop', 'knight', 'rook', 'queen']);
  const VALUES = Object.freeze({ pawn: 1, knight: 3, bishop: 3, rook: 5, queen: 9 });
  const PROMO_ROLE = Object.freeze({ Q: 'queen', R: 'rook', B: 'bishop', N: 'knight' });
  const PIECE_LETTER_ROLE = Object.freeze({
    P: 'pawn',
    N: 'knight',
    B: 'bishop',
    R: 'rook',
    Q: 'queen',
    K: 'king'
  });
  const FEN_ROLE = Object.freeze({
    p: 'pawn',
    n: 'knight',
    b: 'bishop',
    r: 'rook',
    q: 'queen',
    k: 'king'
  });
  const FILES = 'abcdefgh';
  const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

  function emptyRoleCounts() {
    return { pawn: 0, knight: 0, bishop: 0, rook: 0, queen: 0 };
  }

  function roleCounts(pawn, knight, bishop, rook, queen) {
    return { pawn: pawn, knight: knight, bishop: bishop, rook: rook, queen: queen };
  }

  function cloneCounts(counts) {
    return {
      white: Object.assign(emptyRoleCounts(), counts && counts.white),
      black: Object.assign(emptyRoleCounts(), counts && counts.black)
    };
  }

  /** Standard chess starting material (kings are intentionally omitted). */
  function defaultInitial() {
    return {
      white: roleCounts(8, 2, 2, 2, 1),
      black: roleCounts(8, 2, 2, 2, 1),
      turn: 'white'
    };
  }

  /* ------------------------------------------------------------------ */
  /* FEN + board representation                                          */
  /* ------------------------------------------------------------------ */

  /**
   * Parse a FEN into a board map, material counts and side to move.
   * Returns null when the placement is malformed or lacks exactly one king
   * per side.
   */
  function parseFen(fen) {
    if (typeof fen !== 'string') return null;
    const parts = fen.trim().split(/\s+/);
    const ranks = parts[0] ? parts[0].split('/') : [];
    if (ranks.length !== 8) return null;

    const board = {};
    const counts = {
      white: emptyRoleCounts(),
      black: emptyRoleCounts(),
      turn: parts[1] === 'b' ? 'black' : 'white'
    };
    const kings = { white: 0, black: 0 };

    for (let row = 0; row < 8; row += 1) {
      const rank = 7 - row;
      let file = 0;
      for (const ch of ranks[row]) {
        if (/[1-8]/.test(ch)) {
          file += Number(ch);
          continue;
        }
        const role = FEN_ROLE[ch.toLowerCase()];
        if (!role) return null;
        if (file > 7) return null;
        const color = ch === ch.toUpperCase() ? 'white' : 'black';
        const square = FILES[file] + (rank + 1);
        board[square] = { color: color, role: role };
        if (role === 'king') kings[color] += 1;
        else counts[color][role] += 1;
        file += 1;
      }
      if (file !== 8) return null;
    }

    if (kings.white !== 1 || kings.black !== 1) return null;
    return { board: board, counts: counts, turn: counts.turn };
  }

  /** Build initial material counts from a FEN (null when malformed). */
  function countsFromFen(fen) {
    const parsed = parseFen(fen);
    return parsed ? parsed.counts : null;
  }

  /** A fresh standard-chess starting position usable for move replay. */
  function defaultPosition() {
    return parseFen(START_FEN);
  }

  function cloneBoard(board) {
    const copy = {};
    for (const square of Object.keys(board)) {
      copy[square] = { color: board[square].color, role: board[square].role };
    }
    return copy;
  }

  function squareName(file, rank) {
    return FILES[file] + (rank + 1);
  }

  function parseSquareName(square) {
    return { file: FILES.indexOf(square[0]), rank: Number(square[1]) - 1 };
  }

  function insideBoard(file, rank) {
    return file >= 0 && file < 8 && rank >= 0 && rank < 8;
  }

  function enemyOf(color) {
    return color === 'white' ? 'black' : 'white';
  }

  /* ------------------------------------------------------------------ */
  /* Reading pieces from the DOM                                         */
  /* ------------------------------------------------------------------ */

  /**
   * Count pieces currently on the board. Accepts an array of class-name strings
   * (for example "white pawn") or objects with a `className` property.
   */
  function countPieces(pieces) {
    const counts = { white: emptyRoleCounts(), black: emptyRoleCounts() };
    for (const item of pieces || []) {
      const className = typeof item === 'string' ? item : (item && item.className) || '';
      const tokens = String(className).split(/\s+/);
      if (tokens.includes('ghost')) continue;
      const color = tokens.includes('white') ? 'white' : tokens.includes('black') ? 'black' : null;
      if (!color) continue;
      const role = ROLES.find((candidate) => tokens.includes(candidate));
      if (!role) continue;
      counts[color][role] += 1;
    }
    return counts;
  }

  /* ------------------------------------------------------------------ */
  /* SAN helpers + promotion counting                                    */
  /* ------------------------------------------------------------------ */

  /** Strip annotations and incidental whitespace from a SAN token. */
  function cleanSan(raw) {
    let text = String(raw == null ? '' : raw).replace(/\s+/g, ' ').trim();
    text = text.replace(/^\d+\.(?:\.\.)?\s*/, '');
    const token = text.split(' ')[0] || '';
    return token.replace(/[!?]+$/g, '');
  }

  /**
   * Count promotions from a SAN sequence. Starting colour can be black for
   * positions imported from a FEN with black to move.
   */
  function promotionsFromSan(moves, firstColor) {
    const promoted = { white: emptyRoleCounts(), black: emptyRoleCounts() };
    const start = firstColor === 'black' ? 'black' : 'white';

    (moves || []).forEach((raw, index) => {
      const san = cleanSan(raw);
      // e8=Q, exd8=R+, e1=N, and old-style e8Q are all accepted.
      const match = san.match(/[a-h][18]=?([QRBN])(?:[+#])?$/i);
      if (!match) return;
      const color = index % 2 === 0 ? start : start === 'white' ? 'black' : 'white';
      const role = PROMO_ROLE[match[1].toUpperCase()];
      if (role) promoted[color][role] += 1;
    });

    return promoted;
  }

  /* ------------------------------------------------------------------ */
  /* Board geometry used by the SAN replay                               */
  /* ------------------------------------------------------------------ */

  function pathClear(board, from, to) {
    const df = to.file - from.file;
    const dr = to.rank - from.rank;
    const stepFile = Math.sign(df);
    const stepRank = Math.sign(dr);
    let file = from.file + stepFile;
    let rank = from.rank + stepRank;
    while (file !== to.file || rank !== to.rank) {
      if (board[squareName(file, rank)]) return false;
      file += stepFile;
      rank += stepRank;
    }
    return true;
  }

  function canPieceReach(board, from, to, role) {
    const df = to.file - from.file;
    const dr = to.rank - from.rank;
    const adf = Math.abs(df);
    const adr = Math.abs(dr);
    if (adf === 0 && adr === 0) return false;

    switch (role) {
      case 'knight':
        return (adf === 1 && adr === 2) || (adf === 2 && adr === 1);
      case 'bishop':
        return adf === adr && pathClear(board, from, to);
      case 'rook':
        return (adf === 0 || adr === 0) && pathClear(board, from, to);
      case 'queen':
        return (adf === adr || adf === 0 || adr === 0) && pathClear(board, from, to);
      case 'king':
        return Math.max(adf, adr) === 1;
      default:
        return false;
    }
  }

  function isSquareAttacked(board, targetSquare, byColor) {
    const target = parseSquareName(targetSquare);
    for (const square of Object.keys(board)) {
      const piece = board[square];
      if (piece.color !== byColor) continue;
      const from = parseSquareName(square);
      const df = target.file - from.file;
      const dr = target.rank - from.rank;
      const adf = Math.abs(df);
      const adr = Math.abs(dr);

      if (piece.role === 'pawn') {
        const forward = byColor === 'white' ? 1 : -1;
        if (adf === 1 && dr === forward) return true;
      } else if (piece.role === 'knight') {
        if ((adf === 1 && adr === 2) || (adf === 2 && adr === 1)) return true;
      } else if (piece.role === 'king') {
        if (Math.max(adf, adr) === 1) return true;
      } else if (piece.role === 'bishop' || piece.role === 'queen') {
        if (adf === adr && pathClear(board, from, target)) return true;
      }
      if ((piece.role === 'rook' || piece.role === 'queen') && (adf === 0 || adr === 0)) {
        if (pathClear(board, from, target)) return true;
      }
    }
    return false;
  }

  function wouldLeaveKingSafe(board, fromSquare, toSquare, color) {
    const test = cloneBoard(board);
    const mover = test[fromSquare];
    delete test[fromSquare];
    test[toSquare] = mover;
    let kingSquare = null;
    for (const square of Object.keys(test)) {
      const piece = test[square];
      if (piece.color === color && piece.role === 'king') {
        kingSquare = square;
        break;
      }
    }
    if (!kingSquare) return true;
    return !isSquareAttacked(test, kingSquare, enemyOf(color));
  }

  /* ------------------------------------------------------------------ */
  /* SAN replay -> chronological capture list                            */
  /* ------------------------------------------------------------------ */

  function applyCastle(board, color, kingSide) {
    const rank = color === 'white' ? 0 : 7;
    const kingFrom = squareName(4, rank);
    const king = board[kingFrom];
    if (!king || king.color !== color || king.role !== 'king') {
      return { ok: false, reason: 'castle-without-king' };
    }
    const rookFrom = squareName(kingSide ? 7 : 0, rank);
    const rook = board[rookFrom];
    if (!rook || rook.color !== color || rook.role !== 'rook') {
      return { ok: false, reason: 'castle-without-rook' };
    }
    const kingTo = squareName(kingSide ? 6 : 2, rank);
    const rookTo = squareName(kingSide ? 5 : 3, rank);
    delete board[kingFrom];
    delete board[rookFrom];
    board[kingTo] = { color: color, role: 'king' };
    board[rookTo] = { color: color, role: 'rook' };
    return {
      ok: true,
      captured: null,
      castling: true,
      moves: [
        { from: kingFrom, to: kingTo },
        { from: rookFrom, to: rookTo }
      ]
    };
  }

  function applySan(board, rawSan, color) {
    let san = cleanSan(rawSan).replace(/[+#]+$/g, '');
    if (!san) return { ok: false, reason: 'empty-san' };
    if (/e\.p\.?$/i.test(san)) san = san.replace(/e\.p\.?$/i, '');
    if (/^[0O]-[0O](-[0O])?$/.test(san)) {
      return applyCastle(board, color, san.replace(/0/g, 'O') === 'O-O');
    }

    const enemy = enemyOf(color);
    const forward = color === 'white' ? 1 : -1;

    // Pawn capture (including en passant and promotion captures): exd5, exd8=Q.
    let match = san.match(/^([a-h])x([a-h])([1-8])(?:=?([QRBN]))?$/);
    if (match) {
      const fromFile = match[1].charCodeAt(0) - 97;
      const toFile = match[2].charCodeAt(0) - 97;
      const toRank = Number(match[3]) - 1;
      const fromRank = toRank - forward;
      if (!insideBoard(fromFile, fromRank) || !insideBoard(toFile, toRank)) {
        return { ok: false, reason: 'pawn-capture-off-board' };
      }
      const fromSquare = squareName(fromFile, fromRank);
      const toSquare = squareName(toFile, toRank);
      const mover = board[fromSquare];
      if (!mover || mover.color !== color || mover.role !== 'pawn') {
        return { ok: false, reason: 'pawn-capture-without-pawn' };
      }

      let capturedSquare = null;
      let captured = null;
      const target = board[toSquare];
      if (target) {
        if (target.color === color || target.role === 'king') {
          return { ok: false, reason: 'illegal-pawn-capture-target' };
        }
        captured = target;
        capturedSquare = toSquare;
        delete board[toSquare];
      } else {
        // En passant: the captured pawn sits beside the destination, not on it.
        const epSquare = squareName(toFile, toRank - forward);
        const epPawn = board[epSquare];
        if (!epPawn || epPawn.color !== enemy || epPawn.role !== 'pawn') {
          return { ok: false, reason: 'en-passant-target-missing' };
        }
        captured = epPawn;
        capturedSquare = epSquare;
        delete board[epSquare];
      }

      delete board[fromSquare];
      const promotion = match[4] ? PROMO_ROLE[match[4]] : null;
      board[toSquare] = { color: color, role: promotion || 'pawn' };
      return {
        ok: true,
        captured: captured ? { color: captured.color, role: captured.role } : null,
        from: fromSquare,
        to: toSquare,
        capturedSquare: capturedSquare,
        moverRole: 'pawn'
      };
    }

    // Pawn push: e4, e3, e8=Q, e8Q.
    match = san.match(/^([a-h])([1-8])(?:=?([QRBN]))?$/);
    if (match) {
      const file = match[1].charCodeAt(0) - 97;
      const toRank = Number(match[2]) - 1;
      const toSquare = squareName(file, toRank);
      if (board[toSquare]) return { ok: false, reason: 'pawn-push-onto-piece' };

      let fromRank = toRank - forward;
      if (!insideBoard(file, fromRank)) return { ok: false, reason: 'pawn-push-off-board' };
      let mover = board[squareName(file, fromRank)];
      if (!mover || mover.color !== color || mover.role !== 'pawn') {
        const doubleRank = toRank - 2 * forward;
        const between = board[squareName(file, toRank - forward)];
        const doubleMover = insideBoard(file, doubleRank)
          ? board[squareName(file, doubleRank)]
          : null;
        if (!between && doubleMover && doubleMover.color === color && doubleMover.role === 'pawn') {
          fromRank = doubleRank;
          mover = doubleMover;
        } else {
          return { ok: false, reason: 'pawn-push-without-pawn' };
        }
      }

      const fromSquare = squareName(file, fromRank);
      delete board[fromSquare];
      const promotion = match[3] ? PROMO_ROLE[match[3]] : null;
      board[toSquare] = { color: color, role: promotion || 'pawn' };
      return {
        ok: true,
        captured: null,
        from: fromSquare,
        to: toSquare,
        capturedSquare: null,
        moverRole: 'pawn'
      };
    }

    // Piece move: Nf3, Nbd2, R1e2, Qh4xe1, Kd2.
    match = san.match(/^([NBRQK])([a-h])?([1-8])?x?([a-h])([1-8])$/);
    if (!match) return { ok: false, reason: 'unrecognised-san:' + san };

    const role = PIECE_LETTER_ROLE[match[1]];
    const fromFileHint = match[2] ? match[2].charCodeAt(0) - 97 : null;
    const fromRankHint = match[3] ? Number(match[3]) - 1 : null;
    const to = { file: match[4].charCodeAt(0) - 97, rank: Number(match[5]) - 1 };
    const toSquare = squareName(to.file, to.rank);

    if (board[toSquare] && board[toSquare].color === color) {
      return { ok: false, reason: 'piece-move-onto-own-piece' };
    }

    let candidates = [];
    for (const square of Object.keys(board)) {
      const piece = board[square];
      if (piece.color !== color || piece.role !== role) continue;
      const from = parseSquareName(square);
      if (fromFileHint !== null && from.file !== fromFileHint) continue;
      if (fromRankHint !== null && from.rank !== fromRankHint) continue;
      if (!canPieceReach(board, from, to, role)) continue;
      candidates.push(square);
    }

    if (candidates.length > 1) {
      const safe = candidates.filter((square) => wouldLeaveKingSafe(board, square, toSquare, color));
      if (safe.length) candidates = safe;
    }
    if (!candidates.length) return { ok: false, reason: 'no-piece-can-reach-' + toSquare };

    const fromSquare = candidates[0];
    const target = board[toSquare];
    if (target && target.role === 'king') return { ok: false, reason: 'king-capture' };

    const mover = board[fromSquare];
    const moverRole = mover.role;
    delete board[fromSquare];
    delete board[toSquare];
    board[toSquare] = mover;
    return {
      ok: true,
      captured: target ? { color: target.color, role: target.role } : null,
      from: fromSquare,
      to: toSquare,
      capturedSquare: target ? toSquare : null,
      moverRole: moverRole
    };
  }

  /**
   * Replay a SAN line from a standard or custom starting position and return
   * every capture in chronological order:
   *   { side: capturer, color: captured colour, role: captured role, ply }
   *
   * The replay does not need to validate checks/mates because its input is
   * already a legal SAN line. It only resolves which piece moved, which is
   * enough to identify every captured piece.
   */
  function replayCaptures(moves, start) {
    let position;
    if (typeof start === 'string') {
      position = parseFen(start);
      if (!position) return { ok: false, captures: [], captureDetails: [], reason: 'invalid-start-fen' };
    } else if (start && start.board && start.turn) {
      position = { board: start.board, counts: start.counts, turn: start.turn };
    } else {
      position = defaultPosition();
    }

    const board = cloneBoard(position.board);
    let turn = position.turn;
    const captures = [];
    const captureDetails = [];
    const list = moves || [];

    // Track a synthetic identity per piece so hover can tell whether the
    // capturing piece is still on the board or was itself captured later.
    const idAt = {};
    let nextId = 0;
    for (const square of Object.keys(board)) {
      idAt[square] = 'piece-' + nextId;
      nextId += 1;
    }

    for (let index = 0; index < list.length; index += 1) {
      const result = applySan(board, list[index], turn);
      if (!result.ok) {
        return {
          ok: false,
          captures: captures,
          captureDetails: captureDetails,
          reason: result.reason,
          ply: index + 1,
          board: board,
          turn: turn
        };
      }

      if (result.castling && Array.isArray(result.moves)) {
        const movedIds = result.moves.map((move) => ({ id: idAt[move.from], to: move.to }));
        for (const move of result.moves) delete idAt[move.from];
        for (const item of movedIds) {
          if (item.id) idAt[item.to] = item.id;
        }
      } else if (result.from && result.to) {
        const moverId = idAt[result.from] || null;
        const capturedId = result.capturedSquare ? idAt[result.capturedSquare] || null : null;
        delete idAt[result.from];
        if (result.capturedSquare) delete idAt[result.capturedSquare];
        if (moverId) idAt[result.to] = moverId;

        if (result.captured) {
          captures.push({
            side: turn,
            color: result.captured.color,
            role: result.captured.role,
            ply: index + 1
          });
          captureDetails.push({
            ply: index + 1,
            side: turn,
            capturedColor: result.captured.color,
            capturedRole: result.captured.role,
            capturedSquare: result.capturedSquare || result.to,
            fromSquare: result.from,
            toSquare: result.to,
            capturerId: moverId,
            capturedId: capturedId,
            capturerColor: turn,
            capturerRole: result.moverRole || null,
            capturerAlive: null,
            capturerSquare: null,
            capturerCapturedPly: null
          });
        }
      }
      turn = enemyOf(turn);
    }

    const finalById = {};
    for (const square of Object.keys(idAt)) {
      const id = idAt[square];
      if (id && board[square]) {
        finalById[id] = { square: square, color: board[square].color, role: board[square].role };
      }
    }
    const capturedById = {};
    for (const detail of captureDetails) {
      if (detail.capturedId && !capturedById[detail.capturedId]) {
        capturedById[detail.capturedId] = detail;
      }
    }
    for (const detail of captureDetails) {
      if (detail.capturerId && finalById[detail.capturerId]) {
        detail.capturerAlive = true;
        detail.capturerSquare = finalById[detail.capturerId].square;
        detail.capturerRole = finalById[detail.capturerId].role;
      } else if (detail.capturerId && capturedById[detail.capturerId]) {
        detail.capturerAlive = false;
        detail.capturerCapturedPly = capturedById[detail.capturerId].ply;
      }
    }

    return {
      ok: true,
      captures: captures,
      captureDetails: captureDetails,
      board: board,
      turn: turn
    };
  }

  /* ------------------------------------------------------------------ */
  /* Material summary                                                    */
  /* ------------------------------------------------------------------ */

  function sumRoles(counts) {
    return ROLES.reduce((sum, role) => sum + (counts[role] || 0), 0);
  }

  function materialPoints(counts) {
    return ROLES.reduce((sum, role) => sum + (counts[role] || 0) * VALUES[role], 0);
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  /**
   * Core capture accounting (ground truth for how many of each piece are gone).
   *
   * For every role, each piece either:
   *   - is still on the board,
   *   - was captured, or
   *   - was promoted into that role (or, for pawns, promoted out of it).
   *
   * Therefore:
   *   captured = initial + promotionsInto - promotionsOutOf - current
   *
   * `byWhite` means "pieces captured by White" (i.e. Black's lost pieces).
   * Surplus pieces are per-role differences, which matches how Lichess's
   * native abbreviated material display decides what is "outweighing".
   */
  function computeCaptures(input) {
    const initial = cloneCounts(input && input.initial);
    const current = cloneCounts(input && input.current);
    const promoted = cloneCounts(input && input.promoted);

    const promoTotalWhite = sumRoles(promoted.white);
    const promoTotalBlack = sumRoles(promoted.black);

    const byWhite = emptyRoleCounts();
    const byBlack = emptyRoleCounts();
    const surplusByWhite = emptyRoleCounts();
    const surplusByBlack = emptyRoleCounts();

    for (const role of ROLES) {
      const whitePromoOut = role === 'pawn' ? promoTotalWhite : 0;
      const blackPromoOut = role === 'pawn' ? promoTotalBlack : 0;

      const maxWhiteCaptured = Math.max(0, initial.black[role] + promoted.black[role] - blackPromoOut);
      const maxBlackCaptured = Math.max(0, initial.white[role] + promoted.white[role] - whitePromoOut);

      byWhite[role] = clamp(maxWhiteCaptured - current.black[role], 0, maxWhiteCaptured);
      byBlack[role] = clamp(maxBlackCaptured - current.white[role], 0, maxBlackCaptured);

      surplusByWhite[role] = Math.max(0, byWhite[role] - byBlack[role]);
      surplusByBlack[role] = Math.max(0, byBlack[role] - byWhite[role]);
    }

    const whitePoints = materialPoints(byWhite);
    const blackPoints = materialPoints(byBlack);
    const diff = whitePoints - blackPoints;
    const leader = diff > 0 ? 'white' : diff < 0 ? 'black' : null;
    const hasSurplus =
      ROLES.some((role) => surplusByWhite[role] > 0) || ROLES.some((role) => surplusByBlack[role] > 0);

    return {
      byWhite: { roles: byWhite, total: sumRoles(byWhite), points: whitePoints },
      byBlack: { roles: byBlack, total: sumRoles(byBlack), points: blackPoints },
      surplus: {
        byWhite: surplusByWhite,
        byBlack: surplusByBlack,
        total: sumRoles(surplusByWhite) + sumRoles(surplusByBlack)
      },
      diff: diff,
      advantage: Math.abs(diff),
      leader: leader,
      hasSurplus: hasSurplus,
      hasCaptures: sumRoles(byWhite) + sumRoles(byBlack) > 0,
      current: current,
      initial: initial,
      promoted: promoted
    };
  }

  /** e.g. "White +2", "Black +3", "Material even". */
  function formatLead(result) {
    if (!result || result.diff === 0) return 'Material even';
    return (result.diff > 0 ? 'White +' : 'Black +') + Math.abs(result.diff);
  }

  /**
   * Translate the board's material difference into the player's perspective.
   * "Our" side is whichever colour is at the bottom of the board (the board
   * orientation the user is currently viewing). The badge always shows "+N";
   * `relation` decides whether it and the unmatched-piece outlines are gold
   * (player leads), red-orange (opponent leads) or neutral (material is even).
   */
  function advantageFor(result, playerColor) {
    const player = playerColor === 'black' ? 'black' : 'white';
    const opponent = enemyOf(player);
    const diff = result && Number.isFinite(result.diff) ? result.diff : 0;
    if (diff === 0) {
      return {
        playerColor: player,
        opponentColor: opponent,
        relation: 'even',
        leadColor: null,
        playerDiff: 0,
        advantage: 0,
        badge: '='
      };
    }
    const playerDiff = player === 'white' ? diff : -diff;
    const playerLeads = playerDiff > 0;
    return {
      playerColor: player,
      opponentColor: opponent,
      relation: playerLeads ? 'player' : 'enemy',
      leadColor: playerLeads ? player : opponent,
      playerDiff: playerDiff,
      advantage: Math.abs(diff),
      badge: '+' + Math.abs(diff)
    };
  }

  /* ------------------------------------------------------------------ */
  /* Chronological rows for the tray                                     */
  /* ------------------------------------------------------------------ */

  /**
   * Combine the authoritative per-role counts with the ordered capture list
   * from replayCaptures(). The result is two flat rows of pieces in capture
   * order, with flags for surplus (gold) and latest (red).
   *
   * If replay data is missing/incomplete, unknown older pieces are added at
   * the front so totals always agree with computeCaptures(). Only captures
   * confirmed by replay can receive "latest" flags.
   */
  function buildCaptureRows(result, captures, options) {
    const newestOnRight = !options || options.newestOnRight !== false;
    const rowKeys = { white: 'byWhite', black: 'byBlack' };
    const sides = ['white', 'black'];
    const colorOf = (side) => (side === 'white' ? 'black' : 'white');

    let ordered = [];
    if (Array.isArray(captures)) {
      for (const capture of captures) {
        if (!capture || (capture.side !== 'white' && capture.side !== 'black')) continue;
        if (!ROLES.includes(capture.role)) continue;
        ordered.push({
          side: capture.side,
          role: capture.role,
          ply: Number.isFinite(capture.ply) ? capture.ply : null,
          inferred: false
        });
      }
    }

    const missingOlder = [];

    // Reconcile replayed counts with the authoritative totals.
    for (const side of sides) {
      for (const role of ROLES) {
        const target = result[rowKeys[side]].roles[role] || 0;
        const positions = [];
        for (let index = 0; index < ordered.length; index += 1) {
          if (ordered[index].side === side && ordered[index].role === role) positions.push(index);
        }
        if (positions.length > target) {
          // Drop the oldest excess pieces, keeping the most recent ones (and
          // therefore the latest-capture markers) intact.
          const drop = new Set(positions.slice(0, positions.length - target));
          ordered = ordered.filter((_, index) => !drop.has(index));
        } else if (positions.length < target) {
          for (let n = 0; n < target - positions.length; n += 1) {
            missingOlder.push({ side: side, role: role, ply: null, inferred: true });
          }
        }
      }
    }

    ordered = missingOlder.concat(ordered);

    // Surplus marking: the most recent N captures of each role are the
    // unmatched / "outweighing" ones. This keeps the newest piece eligible
    // for both the red and gold markers.
    for (const side of sides) {
      for (const role of ROLES) {
        const surplusCount = result.surplus[rowKeys[side]][role] || 0;
        if (!surplusCount) continue;
        const positions = [];
        for (let index = 0; index < ordered.length; index += 1) {
          if (ordered[index].side === side && ordered[index].role === role) positions.push(index);
        }
        for (const index of positions.slice(-surplusCount)) ordered[index].surplus = true;
      }
    }

    // Latest capture by each side, and the overall most recent capture.
    const lastBySide = { white: -1, black: -1 };
    let lastOverall = -1;
    for (let index = 0; index < ordered.length; index += 1) {
      const piece = ordered[index];
      if (piece.inferred || piece.ply === null) continue;
      lastBySide[piece.side] = index;
      lastOverall = index;
    }
    if (lastOverall >= 0) ordered[lastOverall].lastMove = true;
    for (const side of sides) {
      if (lastBySide[side] >= 0) ordered[lastBySide[side]].latest = true;
    }

    // 1-based capture ordinal within each side (also useful in tooltips).
    const counts = { white: 0, black: 0 };
    for (const piece of ordered) {
      counts[piece.side] += 1;
      piece.order = counts[piece.side];
    }

    const chronological = ordered.map((piece) => ({
      side: piece.side,
      role: piece.role,
      color: colorOf(piece.side),
      ply: piece.ply,
      order: piece.order,
      inferred: !!piece.inferred,
      surplus: !!piece.surplus,
      latest: !!piece.latest,
      lastMove: !!piece.lastMove
    }));

    const display = newestOnRight ? chronological : chronological.slice().reverse();
    const pieceOrder = options && options.pieceOrder === 'chesscom' ? 'chesscom' : 'chronological';
    const rowFor = (side) => display.filter((piece) => piece.side === side);
    const groupedRow = (pieces) => {
      if (pieceOrder !== 'chesscom') return pieces;
      const groups = [];
      for (const role of CHESSCOM_ROLE_ORDER) {
        for (const piece of pieces) {
          if (piece.role === role) groups.push(piece);
        }
      }
      return groups;
    };

    return {
      rows: {
        white: groupedRow(rowFor('white')),
        black: groupedRow(rowFor('black'))
      },
      newestOnRight: newestOnRight,
      pieceOrder: pieceOrder,
      hasLatest: lastOverall >= 0
    };
  }

  /**
   * Fallback equivalent of selectActiveLine for simple flat arrays: kept so
   * callers can rely on one clear helper for tree move lists.
   */
  function selectActiveLine(entries, activePath) {
    if (!entries || !entries.length) return [];
    if (!activePath) return [];
    return entries
      .filter((entry) => entry && entry.p && activePath.startsWith(entry.p))
      .map((entry) => entry.san);
  }

  return Object.freeze({
    ROLES: ROLES,
    CHESSCOM_ROLE_ORDER: CHESSCOM_ROLE_ORDER,
    VALUES: VALUES,
    emptyRoleCounts: emptyRoleCounts,
    defaultInitial: defaultInitial,
    defaultPosition: defaultPosition,
    parseFen: parseFen,
    countsFromFen: countsFromFen,
    countPieces: countPieces,
    cleanSan: cleanSan,
    promotionsFromSan: promotionsFromSan,
    replayCaptures: replayCaptures,
    computeCaptures: computeCaptures,
    formatLead: formatLead,
    advantageFor: advantageFor,
    buildCaptureRows: buildCaptureRows,
    selectActiveLine: selectActiveLine
  });
});
