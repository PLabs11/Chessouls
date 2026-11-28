import crypto from 'node:crypto';
import {
  ABILITY_CATALOG,
  getEffectiveSoulCost,
  PIECE_NAMES_ES,
  type AbilityId,
  type Beacon,
  type BoardCoord,
  type Bonfire,
  type ChessPiece,
  type ClientRoomState,
  type CombatLogEntry,
  type CovenantId,
  type PieceKind,
  type PieceSide,
  type PlayerInfo,
  type RoomPhase,
  type TileVisibility,
  type VisibleTile,
  type VisualCue,
} from '../shared/gameTypes.ts';

export interface ServerChessState {
  roomId: string;
  roomName: string;
  isPrivate: boolean;
  isPractice: boolean;
  phase: RoomPhase;
  bossPhase2: boolean;
  turnNumber: number;
  currentTurnSide: PieceSide;
  abilityUsedThisTurn: boolean;
  players: PlayerInfo[];
  grid: (ChessPiece | null)[][];
  bonfires: Bonfire[];
  beacons: Beacon[];
  capturedByWhite: PieceKind[];
  capturedByBlack: PieceKind[];
  lastMoveFrom: BoardCoord | null;
  lastMoveTo: BoardCoord | null;
  turnDeadline: number | null;
  winnerSide: PieceSide | null;
  winReason: string | null;
  finishedAt: string | null;
  logs: CombatLogEntry[];
}

function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(4).toString('hex')}`;
}

export function inBounds(r: number, c: number): boolean {
  return r >= 0 && r < 8 && c >= 0 && c < 8;
}

export function coordLabel(coord: BoardCoord): string {
  const files = 'abcdefgh';
  return `${files[coord.col] ?? '?'}${8 - coord.row}`;
}

export function createInitialGrid(
  whiteCovenant: CovenantId = 'sunlight',
  blackCovenant: CovenantId = 'sunlight'
): (ChessPiece | null)[][] {
  const grid: (ChessPiece | null)[][] = Array.from({ length: 8 }, () =>
    Array.from({ length: 8 }, () => null)
  );

  const backRank: PieceKind[] = [
    'rook',
    'knight',
    'bishop',
    'queen',
    'king',
    'bishop',
    'knight',
    'rook',
  ];

  const spawn = (side: PieceSide, kind: PieceKind, row: number, col: number) => {
    const cov = side === 'white' ? whiteCovenant : blackCovenant;
    const shroudTurns = cov === 'darkmoon' && kind === 'queen' ? 2 : 0;
    grid[row][col] = {
      id: `${side}_${kind}_${row}_${col}`,
      side,
      kind,
      hasMoved: false,
      shieldTurns: 0,
      stunTurns: 0,
      shroudTurns,
    };
  };

  for (let col = 0; col < 8; col += 1) {
    spawn('black', backRank[col], 0, col);
    spawn('black', 'pawn', 1, col);
    spawn('white', 'pawn', 6, col);
    spawn('white', backRank[col], 7, col);
  }

  return grid;
}

export function appendChessLog(
  state: ServerChessState,
  actorName: string,
  message: string,
  tone: CombatLogEntry['tone'],
  actorSide?: PieceSide,
  abilityName?: string
): void {
  state.logs.push({
    id: makeId('log'),
    turnNumber: state.turnNumber,
    actorName,
    actorSide,
    abilityName,
    message,
    tone,
  });
  if (state.logs.length > 80) {
    state.logs.shift();
  }
}

export function getPseudoLegalMoves(
  grid: (ChessPiece | null)[][],
  from: BoardCoord
): BoardCoord[] {
  const piece = grid[from.row]?.[from.col];
  if (!piece || piece.stunTurns > 0) return [];

  const moves: BoardCoord[] = [];
  const dir = piece.side === 'white' ? -1 : 1;

  const pushIfEmpty = (r: number, c: number): boolean => {
    if (!inBounds(r, c)) return false;
    if (!grid[r][c]) {
      moves.push({ row: r, col: c });
      return true;
    }
    return false;
  };

  const pushIfEnemy = (r: number, c: number): void => {
    if (!inBounds(r, c)) return;
    const target = grid[r][c];
    if (target && target.side !== piece.side) {
      moves.push({ row: r, col: c });
    }
  };

  const slide = (dr: number, dc: number) => {
    let r = from.row + dr;
    let c = from.col + dc;
    while (inBounds(r, c)) {
      const occupant = grid[r][c];
      if (!occupant) {
        moves.push({ row: r, col: c });
      } else {
        if (occupant.side !== piece.side) {
          moves.push({ row: r, col: c });
        }
        break;
      }
      r += dr;
      c += dc;
    }
  };

  switch (piece.kind) {
    case 'pawn': {
      const oneStep = from.row + dir;
      if (pushIfEmpty(oneStep, from.col) && !piece.hasMoved) {
        pushIfEmpty(from.row + dir * 2, from.col);
      }
      pushIfEnemy(oneStep, from.col - 1);
      pushIfEnemy(oneStep, from.col + 1);
      break;
    }
    case 'rook': {
      slide(1, 0);
      slide(-1, 0);
      slide(0, 1);
      slide(0, -1);
      break;
    }
    case 'bishop': {
      slide(1, 1);
      slide(1, -1);
      slide(-1, 1);
      slide(-1, -1);
      break;
    }
    case 'queen': {
      slide(1, 0);
      slide(-1, 0);
      slide(0, 1);
      slide(0, -1);
      slide(1, 1);
      slide(1, -1);
      slide(-1, 1);
      slide(-1, -1);
      break;
    }
    case 'knight': {
      const jumps = [
        [-2, -1],
        [-2, 1],
        [-1, -2],
        [-1, 2],
        [1, -2],
        [1, 2],
        [2, -1],
        [2, 1],
      ];
      for (const [dr, dc] of jumps) {
        const r = from.row + dr;
        const c = from.col + dc;
        if (!inBounds(r, c)) continue;
        const occ = grid[r][c];
        if (!occ || occ.side !== piece.side) {
          moves.push({ row: r, col: c });
        }
      }
      break;
    }
    case 'king': {
      for (let dr = -1; dr <= 1; dr += 1) {
        for (let dc = -1; dc <= 1; dc += 1) {
          if (dr === 0 && dc === 0) continue;
          const r = from.row + dr;
          const c = from.col + dc;
          if (!inBounds(r, c)) continue;
          const occ = grid[r][c];
          if (!occ || occ.side !== piece.side) {
            moves.push({ row: r, col: c });
          }
        }
      }
      // Castling (Enroque) when King and Rook haven't moved and path is clear
      if (!piece.hasMoved && from.col === 4) {
        const kingRow = from.row;
        const rookKingSide = grid[kingRow][7];
        if (
          rookKingSide &&
          rookKingSide.side === piece.side &&
          rookKingSide.kind === 'rook' &&
          !rookKingSide.hasMoved &&
          !grid[kingRow][5] &&
          !grid[kingRow][6]
        ) {
          moves.push({ row: kingRow, col: 6 });
        }
        const rookQueenSide = grid[kingRow][0];
        if (
          rookQueenSide &&
          rookQueenSide.side === piece.side &&
          rookQueenSide.kind === 'rook' &&
          !rookQueenSide.hasMoved &&
          !grid[kingRow][1] &&
          !grid[kingRow][2] &&
          !grid[kingRow][3]
        ) {
          moves.push({ row: kingRow, col: 2 });
        }
      }
      break;
    }
  }

  return moves;
}

export function computeVisibilityMatrix(
  state: ServerChessState,
  viewerSide: PieceSide
): TileVisibility[][] {
  const clearSet = new Set<string>();
  const key = (r: number, c: number) => `${r},${c}`;

  const mark3x3 = (cr: number, cc: number) => {
    for (let dr = -1; dr <= 1; dr += 1) {
      for (let dc = -1; dc <= 1; dc += 1) {
        const nr = cr + dr;
        const nc = cc + dc;
        if (inBounds(nr, nc)) clearSet.add(key(nr, nc));
      }
    }
  };

  for (let r = 0; r < 8; r += 1) {
    for (let c = 0; c < 8; c += 1) {
      const p = state.grid[r][c];
      if (!p || p.side !== viewerSide) continue;
      clearSet.add(key(r, c));

      if (p.kind === 'king') {
        mark3x3(r, c);
      } else if (p.kind === 'pawn') {
        const dir = p.side === 'white' ? -1 : 1;
        if (inBounds(r + dir, c)) clearSet.add(key(r + dir, c));
        if (
          !p.hasMoved &&
          inBounds(r + dir, c) &&
          !state.grid[r + dir][c] &&
          inBounds(r + dir * 2, c)
        ) {
          clearSet.add(key(r + dir * 2, c));
        }
        if (inBounds(r + dir, c - 1)) clearSet.add(key(r + dir, c - 1));
        if (inBounds(r + dir, c + 1)) clearSet.add(key(r + dir, c + 1));
      } else {
        const savedStun = p.stunTurns;
        p.stunTurns = 0;
        const moves = getPseudoLegalMoves(state.grid, { row: r, col: c });
        p.stunTurns = savedStun;
        for (const m of moves) {
          clearSet.add(key(m.row, m.col));
        }
      }
    }
  }

  for (const bf of state.bonfires) {
    if (bf.side === viewerSide) {
      mark3x3(bf.row, bf.col);
    }
  }

  for (const bc of state.beacons) {
    if (bc.side === viewerSide && bc.turnsLeft > 0) {
      mark3x3(bc.row, bc.col);
    }
  }

  const vis: TileVisibility[][] = Array.from({ length: 8 }, () =>
    Array.from({ length: 8 }, () => 'hidden')
  );

  for (let r = 0; r < 8; r += 1) {
    for (let c = 0; c < 8; c += 1) {
      if (clearSet.has(key(r, c))) {
        vis[r][c] = 'clear';
      } else {
        let nearClear = false;
        for (let dr = -1; dr <= 1; dr += 1) {
          for (let dc = -1; dc <= 1; dc += 1) {
            if (clearSet.has(key(r + dr, c + dc))) {
              nearClear = true;
              break;
            }
          }
          if (nearClear) break;
        }
        vis[r][c] = nearClear ? 'mist' : 'hidden';
      }
    }
  }

  return vis;
}

export function findCheckSide(state: ServerChessState): PieceSide | null {
  for (const targetSide of ['white', 'black'] as const) {
    let kingPos: BoardCoord | null = null;
    for (let r = 0; r < 8; r += 1) {
      for (let c = 0; c < 8; c += 1) {
        const p = state.grid[r][c];
        if (p && p.side === targetSide && p.kind === 'king') {
          kingPos = { row: r, col: c };
          break;
        }
      }
      if (kingPos) break;
    }
    if (!kingPos) continue;

    for (let r = 0; r < 8; r += 1) {
      for (let c = 0; c < 8; c += 1) {
        const attacker = state.grid[r][c];
        if (!attacker || attacker.side === targetSide) continue;
        const savedStun = attacker.stunTurns;
        attacker.stunTurns = 0;
        const moves = getPseudoLegalMoves(state.grid, { row: r, col: c });
        attacker.stunTurns = savedStun;
        if (moves.some((m) => m.row === kingPos!.row && m.col === kingPos!.col)) {
          return targetSide;
        }
      }
    }
  }
  return null;
}

export function projectStateForPlayer(
  state: ServerChessState,
  playerId: string
): ClientRoomState {
  const player = state.players.find((p) => p.id === playerId) ?? state.players[0];
  const mySide: PieceSide = player.side;
  const visMatrix = computeVisibilityMatrix(state, mySide);

  const board: VisibleTile[][] = Array.from({ length: 8 }, (_, r) =>
    Array.from({ length: 8 }, (__, c) => {
      const rawVis = visMatrix[r][c];
      const occupant = state.grid[r][c];
      const bonfire = state.bonfires.find((b) => b.row === r && b.col === c);
      const beacon = state.beacons.find((b) => b.row === r && b.col === c && b.turnsLeft > 0);

      if (occupant && occupant.side !== mySide && occupant.shroudTurns > 0) {
        return {
          row: r,
          col: c,
          visibility: 'mist',
          piece: null,
          veiledEnemy: rawVis !== 'hidden',
          bonfireSide: rawVis === 'clear' ? (bonfire?.side ?? null) : null,
          beaconSide: beacon?.side === mySide ? beacon.side : null,
        };
      }

      if (rawVis === 'clear') {
        return {
          row: r,
          col: c,
          visibility: 'clear',
          piece: occupant ? { ...occupant } : null,
          veiledEnemy: false,
          bonfireSide: bonfire?.side ?? null,
          beaconSide: beacon?.side ?? null,
        };
      }

      if (rawVis === 'mist') {
        const hasEnemy = Boolean(occupant && occupant.side !== mySide);
        return {
          row: r,
          col: c,
          visibility: 'mist',
          piece: occupant && occupant.side === mySide ? { ...occupant } : null,
          veiledEnemy: hasEnemy,
          bonfireSide: null,
          beaconSide: null,
        };
      }

      return {
        row: r,
        col: c,
        visibility: 'hidden',
        piece: null,
        veiledEnemy: false,
        bonfireSide: null,
        beaconSide: null,
      };
    })
  );

  // Full board reveal strictly once match has finished
  const revealedBoard: VisibleTile[][] | null =
    state.phase === 'FINISHED'
      ? Array.from({ length: 8 }, (_, r) =>
          Array.from({ length: 8 }, (__, c) => {
            const occupant = state.grid[r][c];
            const bonfire = state.bonfires.find((b) => b.row === r && b.col === c);
            return {
              row: r,
              col: c,
              visibility: 'clear',
              piece: occupant ? { ...occupant } : null,
              veiledEnemy: false,
              bonfireSide: bonfire?.side ?? null,
              beaconSide: null,
            };
          })
        )
      : null;

  const rawCheck = findCheckSide(state);
  const inCheckSide = rawCheck === mySide ? mySide : null;

  const fromVisible =
    state.lastMoveFrom && visMatrix[state.lastMoveFrom.row]?.[state.lastMoveFrom.col] === 'clear'
      ? state.lastMoveFrom
      : null;
  const toVisible =
    state.lastMoveTo && visMatrix[state.lastMoveTo.row]?.[state.lastMoveTo.col] === 'clear'
      ? state.lastMoveTo
      : null;

  return {
    roomId: state.roomId,
    roomName: state.roomName,
    isPrivate: state.isPrivate,
    isPractice: state.isPractice,
    phase: state.phase,
    bossPhase2: state.bossPhase2,
    turnNumber: state.turnNumber,
    currentTurnSide: state.currentTurnSide,
    abilityUsedThisTurn: state.abilityUsedThisTurn,
    mySide,
    players: state.players.map((p) => ({ ...p })),
    board,
    revealedBoard,
    capturedByWhite: [...state.capturedByWhite],
    capturedByBlack: [...state.capturedByBlack],
    inCheckSide,
    lastMoveFrom: fromVisible,
    lastMoveTo: toVisible,
    turnDeadline: state.turnDeadline,
    winnerSide: state.winnerSide,
    winReason: state.winReason,
    finishedAt: state.finishedAt,
    logs: state.logs,
  };
}

function checkAndTriggerBossPhase2(state: ServerChessState, cues: VisualCue[]): void {
  if (!state.isPractice || state.bossPhase2 || state.phase !== 'PLAYING') return;
  const bot = state.players.find((p) => p.isBot);
  if (!bot) return;

  const botPieces: { piece: ChessPiece; row: number; col: number }[] = [];
  let hasQueen = false;
  for (let r = 0; r < 8; r += 1) {
    for (let c = 0; c < 8; c += 1) {
      const p = state.grid[r][c];
      if (p && p.side === bot.side) {
        botPieces.push({ piece: p, row: r, col: c });
        if (p.kind === 'queen') hasQueen = true;
      }
    }
  }

  if (!hasQueen || botPieces.length <= 7) {
    state.bossPhase2 = true;
    bot.souls = Math.min(bot.maxSouls, bot.souls + 3);
    const kingEntry = botPieces.find((x) => x.piece.kind === 'king');
    if (kingEntry) {
      kingEntry.piece.shroudTurns = Math.max(kingEntry.piece.shroudTurns, 2);
      kingEntry.piece.shieldTurns = Math.max(kingEntry.piece.shieldTurns, 1);
      cues.push({
        id: makeId('cue'),
        row: kingEntry.row,
        col: kingEntry.col,
        label: 'FASE 2: SEÑOR DESATADO',
        tone: 'mist',
      });
    }
    appendChessLog(
      state,
      bot.name,
      '¡Entra en Segunda Fase! Aviva la niebla oscura, gana +3 Almas y protege al Señor.',
      'ability',
      bot.side,
      'Segunda Fase'
    );
  }
}

export function endTurnAndTick(state: ServerChessState): void {
  const endingSide = state.currentTurnSide;
  for (let r = 0; r < 8; r += 1) {
    for (let c = 0; c < 8; c += 1) {
      const p = state.grid[r][c];
      if (!p) continue;
      if (p.side === endingSide) {
        if (p.stunTurns > 0) p.stunTurns -= 1;
      } else {
        if (p.shieldTurns > 0) p.shieldTurns -= 1;
        if (p.shroudTurns > 0) p.shroudTurns -= 1;
      }
    }
  }

  state.beacons = state.beacons
    .map((b) => (b.side === endingSide ? { ...b, turnsLeft: b.turnsLeft - 1 } : b))
    .filter((b) => b.turnsLeft > 0);

  state.currentTurnSide = endingSide === 'white' ? 'black' : 'white';
  state.turnNumber += 1;
  state.abilityUsedThisTurn = false;

  const nextPlayer = state.players.find((p) => p.side === state.currentTurnSide);
  if (nextPlayer) {
    nextPlayer.souls = Math.min(nextPlayer.maxSouls, nextPlayer.souls + 1);
  }
}

const VALID_PROMOTIONS: PieceKind[] = ['queen', 'rook', 'knight', 'bishop'];

export function executeChessMove(
  state: ServerChessState,
  side: PieceSide,
  from: BoardCoord,
  to: BoardCoord,
  spectralStunTarget?: BoardCoord,
  promotion?: PieceKind
): { ok: boolean; error?: string; cues: VisualCue[] } {
  if (state.phase !== 'PLAYING' || state.currentTurnSide !== side) {
    return { ok: false, error: 'No es tu turno.', cues: [] };
  }

  if (!inBounds(from.row, from.col) || !inBounds(to.row, to.col)) {
    return { ok: false, error: 'Coordenadas fuera del tablero.', cues: [] };
  }

  const piece = state.grid[from.row][from.col];
  if (!piece || piece.side !== side) {
    return { ok: false, error: 'Pieza no válida.', cues: [] };
  }

  if (piece.stunTurns > 0) {
    return { ok: false, error: 'Esta pieza está aturdida este turno.', cues: [] };
  }

  const legal = getPseudoLegalMoves(state.grid, from);
  if (!legal.some((m) => m.row === to.row && m.col === to.col)) {
    return { ok: false, error: 'Movimiento ilegal según las reglas del ajedrez.', cues: [] };
  }

  const actorPlayer = state.players.find((p) => p.side === side)!;
  const cues: VisualCue[] = [];
  const target = state.grid[to.row][to.col];

  let usedSpectral = false;
  if (piece.kind === 'knight' && spectralStunTarget !== undefined) {
    if (state.abilityUsedThisTurn) {
      return { ok: false, error: 'Ya usaste una habilidad este turno.', cues: [] };
    }
    const cost = getEffectiveSoulCost('spectral_leap', actorPlayer.covenant);
    if (actorPlayer.souls < cost) {
      return { ok: false, error: 'Almas insuficientes para Salto Espectral.', cues: [] };
    }
    usedSpectral = true;
    actorPlayer.souls -= cost;
    actorPlayer.abilitiesUsed += 1;
    state.abilityUsedThisTurn = true;
  }

  // Check if target has an active shield
  if (target && target.side !== side && target.shieldTurns > 0) {
    target.shieldTurns = 0;
    state.lastMoveFrom = from;
    state.lastMoveTo = to;
    cues.push({
      id: makeId('cue'),
      row: to.row,
      col: to.col,
      label: '¡ESCUDO ROTO!',
      tone: 'shield',
    });
    appendChessLog(
      state,
      actorPlayer.name,
      `${PIECE_NAMES_ES[piece.kind]} golpeó a ${PIECE_NAMES_ES[target.kind]} en ${coordLabel(to)} y rompió su Escudo.`,
      'ability',
      side,
      'Escudo Roto'
    );
    endTurnAndTick(state);
    return { ok: true, cues };
  }

  // Execute move / capture / castling
  state.grid[from.row][from.col] = null;
  piece.hasMoved = true;

  let castled = false;
  if (piece.kind === 'king' && Math.abs(to.col - from.col) === 2) {
    const isKingSide = to.col > from.col;
    const rookFromCol = isKingSide ? 7 : 0;
    const rookToCol = isKingSide ? 5 : 3;
    const rook = state.grid[from.row][rookFromCol];
    if (rook && rook.kind === 'rook') {
      state.grid[from.row][rookFromCol] = null;
      rook.hasMoved = true;
      state.grid[from.row][rookToCol] = rook;
      castled = true;
    }
  }

  let promotedKind: PieceKind | null = null;
  if (piece.kind === 'pawn' && (to.row === 0 || to.row === 7)) {
    const chosen = promotion && VALID_PROMOTIONS.includes(promotion) ? promotion : 'queen';
    piece.kind = chosen;
    promotedKind = chosen;
  }

  state.grid[to.row][to.col] = piece;
  state.lastMoveFrom = from;
  state.lastMoveTo = to;

  // Extinguish enemy bonfire if stepped on
  const bfIdx = state.bonfires.findIndex((b) => b.row === to.row && b.col === to.col && b.side !== side);
  if (bfIdx !== -1) {
    state.bonfires.splice(bfIdx, 1);
    actorPlayer.souls = Math.min(actorPlayer.maxSouls, actorPlayer.souls + 1);
    cues.push({
      id: makeId('cue'),
      row: to.row,
      col: to.col,
      label: 'Hoguera Apagada +1 Alma',
      tone: 'mist',
    });
    appendChessLog(
      state,
      actorPlayer.name,
      `Apagó una Hoguera enemiga en ${coordLabel(to)}.`,
      'mist',
      side
    );
  }

  if (target && target.side !== side) {
    const captureSouls = actorPlayer.covenant === 'chaos' ? 3 : 2;
    actorPlayer.captures += 1;
    actorPlayer.souls = Math.min(actorPlayer.maxSouls, actorPlayer.souls + captureSouls);
    if (side === 'white') {
      state.capturedByWhite.push(target.kind);
    } else {
      state.capturedByBlack.push(target.kind);
    }

    cues.push({
      id: makeId('cue'),
      row: to.row,
      col: to.col,
      label: `¡${PIECE_NAMES_ES[target.kind].toUpperCase()} CAÍDO!`,
      tone: 'damage',
    });

    appendChessLog(
      state,
      actorPlayer.name,
      `${PIECE_NAMES_ES[piece.kind]} (${coordLabel(from)}) abatió a ${PIECE_NAMES_ES[target.kind]} en ${coordLabel(to)} (+${captureSouls} Almas).`,
      'capture',
      side
    );

    if (target.kind === 'king') {
      state.phase = 'FINISHED';
      state.winnerSide = side;
      state.turnDeadline = null;
      state.winReason = 'El Señor de la Ceniza rival ha caído en combate.';
      state.finishedAt = new Date().toISOString();
      appendChessLog(
        state,
        'Crisol',
        `¡${actorPlayer.name} ha derrotado al Señor rival!`,
        'system',
        side
      );
      return { ok: true, cues };
    }
  } else if (castled) {
    appendChessLog(
      state,
      actorPlayer.name,
      `Ejecutó Enroque Real hacia ${coordLabel(to)}.`,
      'move',
      side
    );
  } else {
    appendChessLog(
      state,
      actorPlayer.name,
      `${PIECE_NAMES_ES[piece.kind]} avanzó de ${coordLabel(from)} a ${coordLabel(to)}${
        promotedKind ? ` (ascendió a ${PIECE_NAMES_ES[promotedKind]})` : ''
      }.`,
      'move',
      side
    );
  }

  if (usedSpectral) {
    state.beacons.push({
      id: makeId('bc'),
      side,
      row: to.row,
      col: to.col,
      turnsLeft: 2,
    });
    if (spectralStunTarget && inBounds(spectralStunTarget.row, spectralStunTarget.col)) {
      const distR = Math.abs(spectralStunTarget.row - to.row);
      const distC = Math.abs(spectralStunTarget.col - to.col);
      const stunVictim = state.grid[spectralStunTarget.row][spectralStunTarget.col];
      if (distR <= 1 && distC <= 1 && stunVictim && stunVictim.side !== side) {
        stunVictim.stunTurns = Math.max(stunVictim.stunTurns, 1);
        cues.push({
          id: makeId('cue'),
          row: spectralStunTarget.row,
          col: spectralStunTarget.col,
          label: 'ATURDIDO',
          tone: 'ability',
        });
        appendChessLog(
          state,
          actorPlayer.name,
          `Activó Salto Espectral en ${coordLabel(to)} y aturdió a ${PIECE_NAMES_ES[stunVictim.kind]} en ${coordLabel(spectralStunTarget)}.`,
          'ability',
          side,
          'Salto Espectral'
        );
      } else {
        appendChessLog(
          state,
          actorPlayer.name,
          `Activó Salto Espectral en ${coordLabel(to)} disipando la niebla 3×3.`,
          'ability',
          side,
          'Salto Espectral'
        );
      }
    }
  }

  checkAndTriggerBossPhase2(state, cues);
  endTurnAndTick(state);
  return { ok: true, cues };
}

export function executeChessAbility(
  state: ServerChessState,
  side: PieceSide,
  pieceId: string,
  abilityId: AbilityId,
  targetCoord?: BoardCoord,
  targetPieceId?: string
): { ok: boolean; error?: string; cues: VisualCue[] } {
  if (state.phase !== 'PLAYING' || state.currentTurnSide !== side) {
    return { ok: false, error: 'No es tu turno.', cues: [] };
  }
  if (state.abilityUsedThisTurn) {
    return { ok: false, error: 'Solo puedes usar una habilidad por turno.', cues: [] };
  }

  const actorPlayer = state.players.find((p) => p.side === side)!;
  const spec = ABILITY_CATALOG[abilityId];
  if (!spec) {
    return { ok: false, error: 'Habilidad desconocida.', cues: [] };
  }
  const cost = getEffectiveSoulCost(abilityId, actorPlayer.covenant);
  if (actorPlayer.souls < cost) {
    return { ok: false, error: `Necesitas ${cost} Almas para usar ${spec.name}.`, cues: [] };
  }

  let casterCoord: BoardCoord | null = null;
  let caster: ChessPiece | null = null;
  for (let r = 0; r < 8; r += 1) {
    for (let c = 0; c < 8; c += 1) {
      const p = state.grid[r][c];
      if (p && p.id === pieceId && p.side === side) {
        caster = p;
        casterCoord = { row: r, col: c };
        break;
      }
    }
    if (caster) break;
  }

  if (!caster || !casterCoord || caster.kind !== spec.pieceKind) {
    return { ok: false, error: 'La pieza seleccionada no posee esa habilidad.', cues: [] };
  }
  if (caster.stunTurns > 0) {
    return { ok: false, error: 'La pieza está aturdida y no puede canalizar habilidades.', cues: [] };
  }

  const cues: VisualCue[] = [];
  const extraDuration = actorPlayer.covenant === 'darkmoon' ? 1 : 0;

  switch (abilityId) {
    case 'hollow_shield': {
      caster.shieldTurns = Math.max(caster.shieldTurns, 2 + extraDuration);
      actorPlayer.souls -= cost;
      actorPlayer.abilitiesUsed += 1;
      state.abilityUsedThisTurn = true;
      cues.push({
        id: makeId('cue'),
        row: casterCoord.row,
        col: casterCoord.col,
        label: 'ESCUDO HUECO',
        tone: 'shield',
      });
      appendChessLog(
        state,
        actorPlayer.name,
        `Hueco en ${coordLabel(casterCoord)} alzó Escudo Hueco.`,
        'ability',
        side,
        spec.name
      );
      return { ok: true, cues };
    }

    case 'iron_bastion': {
      caster.shieldTurns = Math.max(caster.shieldTurns, 2);
      for (let i = 0; i < 8; i += 2) {
        state.beacons.push({ id: makeId('bc'), side, row: casterCoord.row, col: i, turnsLeft: 2 });
        state.beacons.push({ id: makeId('bc'), side, row: i, col: casterCoord.col, turnsLeft: 2 });
      }
      actorPlayer.souls -= cost;
      actorPlayer.abilitiesUsed += 1;
      state.abilityUsedThisTurn = true;
      cues.push({
        id: makeId('cue'),
        row: casterCoord.row,
        col: casterCoord.col,
        label: 'MURALLA + VISIÓN',
        tone: 'shield',
      });
      appendChessLog(
        state,
        actorPlayer.name,
        `Centinela en ${coordLabel(casterCoord)} activó Muralla de Anor y disipó la niebla axial.`,
        'ability',
        side,
        spec.name
      );
      return { ok: true, cues };
    }

    case 'guiding_light': {
      if (!targetCoord || !inBounds(targetCoord.row, targetCoord.col)) {
        return { ok: false, error: 'Selecciona una casilla para iluminar.', cues: [] };
      }
      state.beacons.push({
        id: makeId('bc'),
        side,
        row: targetCoord.row,
        col: targetCoord.col,
        turnsLeft: 3,
      });
      actorPlayer.souls -= cost;
      actorPlayer.abilitiesUsed += 1;
      state.abilityUsedThisTurn = true;
      cues.push({
        id: makeId('cue'),
        row: targetCoord.row,
        col: targetCoord.col,
        label: 'LUZ GUIADORA',
        tone: 'ability',
      });
      appendChessLog(
        state,
        actorPlayer.name,
        `Clérigo iluminó la niebla en torno a ${coordLabel(targetCoord)} durante 3 rondas.`,
        'mist',
        side,
        spec.name
      );
      return { ok: true, cues };
    }

    case 'mist_veil': {
      let ally: ChessPiece | null = null;
      let allyCoord: BoardCoord | null = null;
      for (let r = 0; r < 8; r += 1) {
        for (let c = 0; c < 8; c += 1) {
          const p = state.grid[r][c];
          if (p && p.side === side && p.id === targetPieceId) {
            ally = p;
            allyCoord = { row: r, col: c };
            break;
          }
        }
        if (ally) break;
      }
      if (!ally || !allyCoord) {
        return { ok: false, error: 'Selecciona una pieza aliada para ocultar en la niebla.', cues: [] };
      }
      ally.shroudTurns = Math.max(ally.shroudTurns, 2 + extraDuration);
      actorPlayer.souls -= cost;
      actorPlayer.abilitiesUsed += 1;
      state.abilityUsedThisTurn = true;
      cues.push({
        id: makeId('cue'),
        row: allyCoord.row,
        col: allyCoord.col,
        label: 'VELO DE NIEBLA',
        tone: 'mist',
      });
      appendChessLog(
        state,
        actorPlayer.name,
        `Clérigo ocultó a ${PIECE_NAMES_ES[ally.kind]} (${coordLabel(allyCoord)}) bajo Velo de Niebla.`,
        'mist',
        side,
        spec.name
      );
      return { ok: true, cues };
    }

    case 'kindle_bonfire': {
      if (!targetCoord || !inBounds(targetCoord.row, targetCoord.col)) {
        return { ok: false, error: 'Elige una casilla vacía adyacente al Rey.', cues: [] };
      }
      const distR = Math.abs(targetCoord.row - casterCoord.row);
      const distC = Math.abs(targetCoord.col - casterCoord.col);
      if (distR > 1 || distC > 1 || (distR === 0 && distC === 0)) {
        return { ok: false, error: 'La Hoguera debe encenderse adyacente al Rey.', cues: [] };
      }
      if (state.grid[targetCoord.row][targetCoord.col]) {
        return { ok: false, error: 'La casilla elegida está ocupada.', cues: [] };
      }

      state.bonfires = state.bonfires.filter(
        (b) => !(b.row === targetCoord.row && b.col === targetCoord.col)
      );
      state.bonfires.push({
        id: makeId('bf'),
        side,
        row: targetCoord.row,
        col: targetCoord.col,
      });
      caster.shieldTurns = Math.max(caster.shieldTurns, 1);
      actorPlayer.souls -= cost;
      actorPlayer.abilitiesUsed += 1;
      state.abilityUsedThisTurn = true;
      cues.push({
        id: makeId('cue'),
        row: targetCoord.row,
        col: targetCoord.col,
        label: 'HOGUERA ENCENDIDA',
        tone: 'ability',
      });
      appendChessLog(
        state,
        actorPlayer.name,
        `El Señor encendió una Hoguera en ${coordLabel(targetCoord)} y obtuvo Escudo.`,
        'ability',
        side,
        spec.name
      );
      return { ok: true, cues };
    }

    case 'chaos_flame': {
      if (!targetCoord || !inBounds(targetCoord.row, targetCoord.col)) {
        return { ok: false, error: 'Selecciona un enemigo en línea de Reina.', cues: [] };
      }
      const vis = computeVisibilityMatrix(state, side);
      if (vis[targetCoord.row][targetCoord.col] !== 'clear') {
        return { ok: false, error: 'El objetivo debe estar fuera de la niebla profunda.', cues: [] };
      }
      const queenMoves = getPseudoLegalMoves(state.grid, casterCoord);
      const target = state.grid[targetCoord.row][targetCoord.col];
      if (!target || target.side === side || !queenMoves.some((m) => m.row === targetCoord.row && m.col === targetCoord.col)) {
        return { ok: false, error: 'El enemigo debe estar al alcance directo de Fuego del Caos.', cues: [] };
      }

      actorPlayer.souls -= cost;
      actorPlayer.abilitiesUsed += 1;
      state.abilityUsedThisTurn = true;

      if (target.shieldTurns > 0) {
        target.shieldTurns = 0;
        cues.push({
          id: makeId('cue'),
          row: targetCoord.row,
          col: targetCoord.col,
          label: 'ESCUDO CALCINADO',
          tone: 'damage',
        });
        appendChessLog(
          state,
          actorPlayer.name,
          `Fuego del Caos destruyó el escudo de ${PIECE_NAMES_ES[target.kind]} en ${coordLabel(targetCoord)}.`,
          'ability',
          side,
          spec.name
        );
      } else if (target.stunTurns > 0 && target.kind !== 'king') {
        state.grid[targetCoord.row][targetCoord.col] = null;
        actorPlayer.captures += 1;
        if (side === 'white') state.capturedByWhite.push(target.kind);
        else state.capturedByBlack.push(target.kind);
        cues.push({
          id: makeId('cue'),
          row: targetCoord.row,
          col: targetCoord.col,
          label: 'INCINERADO',
          tone: 'damage',
        });
        appendChessLog(
          state,
          actorPlayer.name,
          `Fuego del Caos incineró a ${PIECE_NAMES_ES[target.kind]} (aturdido) en ${coordLabel(targetCoord)}.`,
          'capture',
          side,
          spec.name
        );
      } else {
        target.stunTurns = Math.max(target.stunTurns, 1);
        cues.push({
          id: makeId('cue'),
          row: targetCoord.row,
          col: targetCoord.col,
          label: 'ATURDIDO',
          tone: 'ability',
        });
        appendChessLog(
          state,
          actorPlayer.name,
          `Fuego del Caos aturdió a ${PIECE_NAMES_ES[target.kind]} en ${coordLabel(targetCoord)}.`,
          'ability',
          side,
          spec.name
        );
      }

      checkAndTriggerBossPhase2(state, cues);
      endTurnAndTick(state);
      return { ok: true, cues };
    }

    default:
      return { ok: false, error: 'Usa Salto Espectral directamente moviendo el Caballo.', cues: [] };
  }
}

const PIECE_VALUES: Record<PieceKind, number> = {
  pawn: 10,
  knight: 32,
  bishop: 34,
  rook: 50,
  queen: 90,
  king: 1000,
};

export function runBotTurn(state: ServerChessState): VisualCue[] {
  const side = state.currentTurnSide;
  const bot = state.players.find((p) => p.side === side);
  if (!bot || state.phase !== 'PLAYING') return [];

  const allCues: VisualCue[] = [];
  const vis = computeVisibilityMatrix(state, side);

  const abilityChanceBoost = state.bossPhase2 ? 25 : 0;

  if (!state.abilityUsedThisTurn && bot.souls >= 3) {
    const myPieces: { piece: ChessPiece; coord: BoardCoord }[] = [];
    for (let r = 0; r < 8; r += 1) {
      for (let c = 0; c < 8; c += 1) {
        const p = state.grid[r][c];
        if (p && p.side === side && p.stunTurns === 0) {
          myPieces.push({ piece: p, coord: { row: r, col: c } });
        }
      }
    }

    const queenEntry = myPieces.find((x) => x.piece.kind === 'queen');
    const chaosCost = getEffectiveSoulCost('chaos_flame', bot.covenant);
    if (queenEntry && bot.souls >= chaosCost && crypto.randomInt(0, 100) < 45 + abilityChanceBoost) {
      const qMoves = getPseudoLegalMoves(state.grid, queenEntry.coord);
      const visibleTarget = qMoves.find((m) => {
        const t = state.grid[m.row][m.col];
        return (
          t &&
          t.side !== side &&
          vis[m.row][m.col] === 'clear' &&
          (t.kind === 'queen' || t.kind === 'rook' || t.stunTurns > 0)
        );
      });
      if (visibleTarget) {
        const res = executeChessAbility(state, side, queenEntry.piece.id, 'chaos_flame', visibleTarget);
        if (res.ok) return res.cues;
      }
    }

    const bishopEntry = myPieces.find((x) => x.piece.kind === 'bishop');
    const shroudTarget = myPieces.find(
      (x) =>
        (x.piece.kind === 'queen' || x.piece.kind === 'rook' || x.piece.kind === 'knight') &&
        x.piece.shroudTurns === 0
    );
    if (bishopEntry && shroudTarget && bot.souls >= 3 && crypto.randomInt(0, 100) < 55 + abilityChanceBoost) {
      const res = executeChessAbility(
        state,
        side,
        bishopEntry.piece.id,
        'mist_veil',
        undefined,
        shroudTarget.piece.id
      );
      if (res.ok) allCues.push(...res.cues);
    } else {
      const rookEntry = myPieces.find((x) => x.piece.kind === 'rook' && x.piece.shieldTurns === 0);
      const bastionCost = getEffectiveSoulCost('iron_bastion', bot.covenant);
      if (rookEntry && bot.souls >= bastionCost && crypto.randomInt(0, 100) < 45 + abilityChanceBoost) {
        const res = executeChessAbility(state, side, rookEntry.piece.id, 'iron_bastion');
        if (res.ok) allCues.push(...res.cues);
      }
    }
  }

  interface CandidateMove {
    from: BoardCoord;
    to: BoardCoord;
    piece: ChessPiece;
    score: number;
  }

  const candidates: CandidateMove[] = [];
  for (let r = 0; r < 8; r += 1) {
    for (let c = 0; c < 8; c += 1) {
      const p = state.grid[r][c];
      if (!p || p.side !== side || p.stunTurns > 0) continue;
      const moves = getPseudoLegalMoves(state.grid, { row: r, col: c });
      for (const m of moves) {
        const target = state.grid[m.row][m.col];
        let score = crypto.randomInt(0, 5);
        if (target && target.side !== side && vis[m.row][m.col] === 'clear') {
          score += PIECE_VALUES[target.kind];
          if (target.shieldTurns > 0) score -= 18;
        }
        const centerDist = Math.abs(3.5 - m.row) + Math.abs(3.5 - m.col);
        score += Math.round((7 - centerDist) * 1.4);
        if (p.kind === 'king') score -= 10;
        candidates.push({ from: { row: r, col: c }, to: m, piece: p, score });
      }
    }
  }

  if (candidates.length === 0) {
    endTurnAndTick(state);
    return allCues;
  }

  candidates.sort((a, b) => b.score - a.score);
  const topPool = candidates.slice(0, Math.min(3, candidates.length));
  const best = topPool[0].score > 20 ? topPool[0] : topPool[crypto.randomInt(0, topPool.length)];

  let stunTarget: BoardCoord | undefined;
  if (best.piece.kind === 'knight' && !state.abilityUsedThisTurn && bot.souls >= 3) {
    for (let dr = -1; dr <= 1; dr += 1) {
      for (let dc = -1; dc <= 1; dc += 1) {
        const nr = best.to.row + dr;
        const nc = best.to.col + dc;
        if (!inBounds(nr, nc)) continue;
        const adj = state.grid[nr][nc];
        if (adj && adj.side !== side && adj.stunTurns === 0) {
          stunTarget = { row: nr, col: nc };
          break;
        }
      }
      if (stunTarget) break;
    }
  }

  const moveRes = executeChessMove(state, side, best.from, best.to, stunTarget);
  return [...allCues, ...moveRes.cues];
}
