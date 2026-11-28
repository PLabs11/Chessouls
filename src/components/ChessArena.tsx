import { useEffect, useMemo, useState } from 'react';
import {
  Flame,
  Shield,
  Sparkles,
  EyeOff,
  RotateCcw,
  AlertTriangle,
  Zap,
  X,
  Eye,
  ScrollText,
} from 'lucide-react';
import { ARENA_BACKDROP_SRC } from '../client/heroAssets';
import {
  ABILITY_CATALOG,
  COVENANT_CATALOG,
  getEffectiveSoulCost,
  PIECE_LORE_LIST,
  PIECE_NAMES_ES,
  type AbilityId,
  type BoardCoord,
  type ClientRoomState,
  type PieceKind,
  type VisibleTile,
  type VisualCue,
} from '../shared/gameTypes';
import { ChessPieceIcon, ChessPiecePortrait, VeiledMistPiece } from './ChessPieceIcon';

interface ChessArenaProps {
  room: ClientRoomState;
  activeCues: VisualCue[];
  onMove: (
    from: BoardCoord,
    to: BoardCoord,
    spectralStunTarget?: BoardCoord,
    promotion?: PieceKind
  ) => void;
  onCastAbility: (
    pieceId: string,
    abilityId: AbilityId,
    targetCoord?: BoardCoord,
    targetPieceId?: string
  ) => void;
  onRematch: () => void;
  onLeaveRoom: () => void;
}

type LogFilter = 'all' | 'abilities' | 'captures';

function getClientLegalMoves(board: VisibleTile[][], from: BoardCoord): BoardCoord[] {
  const piece = board[from.row]?.[from.col]?.piece;
  if (!piece || piece.stunTurns > 0) return [];
  const moves: BoardCoord[] = [];
  const inB = (r: number, c: number) => r >= 0 && r < 8 && c >= 0 && c < 8;
  const dir = piece.side === 'white' ? -1 : 1;

  const isEnemyOnTile = (r: number, c: number) => {
    const t = board[r][c];
    return Boolean((t.piece && t.piece.side !== piece.side) || t.veiledEnemy);
  };

  const isFriendlyOnTile = (r: number, c: number) => {
    const t = board[r][c];
    return Boolean(t.piece && t.piece.side === piece.side);
  };

  const slide = (dr: number, dc: number) => {
    let r = from.row + dr;
    let c = from.col + dc;
    while (inB(r, c)) {
      if (isFriendlyOnTile(r, c)) break;
      moves.push({ row: r, col: c });
      if (isEnemyOnTile(r, c)) break;
      r += dr;
      c += dc;
    }
  };

  switch (piece.kind) {
    case 'pawn': {
      const one = from.row + dir;
      if (inB(one, from.col) && !isFriendlyOnTile(one, from.col) && !isEnemyOnTile(one, from.col)) {
        moves.push({ row: one, col: from.col });
        const two = from.row + dir * 2;
        if (
          !piece.hasMoved &&
          inB(two, from.col) &&
          !isFriendlyOnTile(two, from.col) &&
          !isEnemyOnTile(two, from.col)
        ) {
          moves.push({ row: two, col: from.col });
        }
      }
      if (inB(one, from.col - 1) && isEnemyOnTile(one, from.col - 1)) {
        moves.push({ row: one, col: from.col - 1 });
      }
      if (inB(one, from.col + 1) && isEnemyOnTile(one, from.col + 1)) {
        moves.push({ row: one, col: from.col + 1 });
      }
      break;
    }
    case 'rook':
      slide(1, 0);
      slide(-1, 0);
      slide(0, 1);
      slide(0, -1);
      break;
    case 'bishop':
      slide(1, 1);
      slide(1, -1);
      slide(-1, 1);
      slide(-1, -1);
      break;
    case 'queen':
      slide(1, 0);
      slide(-1, 0);
      slide(0, 1);
      slide(0, -1);
      slide(1, 1);
      slide(1, -1);
      slide(-1, 1);
      slide(-1, -1);
      break;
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
        if (inB(r, c) && !isFriendlyOnTile(r, c)) moves.push({ row: r, col: c });
      }
      break;
    }
    case 'king': {
      for (let dr = -1; dr <= 1; dr += 1) {
        for (let dc = -1; dc <= 1; dc += 1) {
          if (dr === 0 && dc === 0) continue;
          const r = from.row + dr;
          const c = from.col + dc;
          if (inB(r, c) && !isFriendlyOnTile(r, c)) moves.push({ row: r, col: c });
        }
      }
      // Castling hints
      if (!piece.hasMoved && from.col === 4) {
        const row = from.row;
        const kRook = board[row]?.[7]?.piece;
        if (
          kRook &&
          kRook.side === piece.side &&
          kRook.kind === 'rook' &&
          !kRook.hasMoved &&
          !board[row][5].piece &&
          !board[row][5].veiledEnemy &&
          !board[row][6].piece &&
          !board[row][6].veiledEnemy
        ) {
          moves.push({ row, col: 6 });
        }
        const qRook = board[row]?.[0]?.piece;
        if (
          qRook &&
          qRook.side === piece.side &&
          qRook.kind === 'rook' &&
          !qRook.hasMoved &&
          !board[row][1].piece &&
          !board[row][1].veiledEnemy &&
          !board[row][2].piece &&
          !board[row][2].veiledEnemy &&
          !board[row][3].piece &&
          !board[row][3].veiledEnemy
        ) {
          moves.push({ row, col: 2 });
        }
      }
      break;
    }
  }

  return moves;
}

export function ChessArena({
  room,
  activeCues,
  onMove,
  onCastAbility,
  onRematch,
  onLeaveRoom,
}: ChessArenaProps) {
  const [selectedCoord, setSelectedCoord] = useState<BoardCoord | null>(null);
  const [pendingAbilityId, setPendingAbilityId] = useState<AbilityId | null>(null);
  const [spectralLanding, setSpectralLanding] = useState<BoardCoord | null>(null);
  const [pendingPromotionMove, setPendingPromotionMove] = useState<{
    from: BoardCoord;
    to: BoardCoord;
  } | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(45);
  const [pieceStyle, setPieceStyle] = useState<'emblems' | 'silhouettes'>('emblems');
  const [logFilter, setLogFilter] = useState<LogFilter>('all');
  const [inspectFullBoard, setInspectFullBoard] = useState<boolean>(false);

  const me = room.players.find((p) => p.side === room.mySide)!;
  const opponent = room.players.find((p) => p.side !== room.mySide)!;
  const isMyTurn = room.phase === 'PLAYING' && room.currentTurnSide === room.mySide;

  useEffect(() => {
    setSelectedCoord(null);
    setPendingAbilityId(null);
    setSpectralLanding(null);
    setPendingPromotionMove(null);
    if (room.phase !== 'FINISHED') {
      setInspectFullBoard(false);
    }
  }, [room.turnNumber, room.phase]);

  useEffect(() => {
    if (room.phase !== 'PLAYING' || !room.turnDeadline) {
      setSecondsLeft(0);
      return;
    }
    const tick = () => {
      setSecondsLeft(Math.max(0, Math.ceil((room.turnDeadline! - Date.now()) / 1000)));
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [room.turnDeadline, room.phase]);

  const activeBoard =
    room.phase === 'FINISHED' && inspectFullBoard && room.revealedBoard
      ? room.revealedBoard
      : room.board;

  const selectedTile = selectedCoord
    ? activeBoard[selectedCoord.row]?.[selectedCoord.col] ?? null
    : null;
  const selectedPiece = selectedTile?.piece ?? null;

  const legalMoves = useMemo(() => {
    if (!isMyTurn || !selectedCoord || !selectedPiece || selectedPiece.side !== room.mySide) {
      return [];
    }
    return getClientLegalMoves(activeBoard, selectedCoord);
  }, [isMyTurn, selectedCoord, selectedPiece, activeBoard, room.mySide]);

  const availableAbilities = useMemo(() => {
    if (!selectedPiece || selectedPiece.side !== room.mySide) return [];
    return Object.values(ABILITY_CATALOG).filter((ab) => ab.pieceKind === selectedPiece.kind);
  }, [selectedPiece, room.mySide]);

  const filteredLogs = useMemo(() => {
    const reversed = [...room.logs].reverse();
    if (logFilter === 'abilities') {
      return reversed.filter((l) => l.tone === 'ability' || l.tone === 'mist');
    }
    if (logFilter === 'captures') {
      return reversed.filter((l) => l.tone === 'capture');
    }
    return reversed;
  }, [room.logs, logFilter]);

  const rowIndices = useMemo(
    () => (room.mySide === 'white' ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0]),
    [room.mySide]
  );
  const colIndices = useMemo(
    () => (room.mySide === 'white' ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0]),
    [room.mySide]
  );

  const isTargetableForAbility = (tile: VisibleTile): boolean => {
    if (!pendingAbilityId || !selectedCoord || !selectedPiece) return false;
    if (pendingAbilityId === 'guiding_light') return true;
    if (pendingAbilityId === 'mist_veil') {
      return Boolean(tile.piece && tile.piece.side === room.mySide);
    }
    if (pendingAbilityId === 'kindle_bonfire') {
      const dr = Math.abs(tile.row - selectedCoord.row);
      const dc = Math.abs(tile.col - selectedCoord.col);
      return dr <= 1 && dc <= 1 && (dr > 0 || dc > 0) && !tile.piece && !tile.veiledEnemy;
    }
    if (pendingAbilityId === 'chaos_flame') {
      return (
        tile.visibility === 'clear' &&
        Boolean(tile.piece && tile.piece.side !== room.mySide) &&
        legalMoves.some((m) => m.row === tile.row && m.col === tile.col)
      );
    }
    return false;
  };

  const handleAbilityButton = (abilityId: AbilityId) => {
    if (!isMyTurn || !selectedPiece || room.abilityUsedThisTurn) return;
    const cost = getEffectiveSoulCost(abilityId, me.covenant);
    const spec = ABILITY_CATALOG[abilityId];
    if (me.souls < cost || selectedPiece.stunTurns > 0) return;

    if (spec.mode === 'instant_self') {
      onCastAbility(selectedPiece.id, abilityId);
      setPendingAbilityId(null);
      return;
    }

    setSpectralLanding(null);
    setPendingAbilityId((curr) => (curr === abilityId ? null : abilityId));
  };

  const handleTileClick = (tile: VisibleTile) => {
    if (room.phase !== 'PLAYING') return;

    if (spectralLanding && selectedCoord) {
      const dr = Math.abs(tile.row - spectralLanding.row);
      const dc = Math.abs(tile.col - spectralLanding.col);
      if (dr <= 1 && dc <= 1 && (tile.piece?.side !== room.mySide || tile.veiledEnemy)) {
        onMove(selectedCoord, spectralLanding, { row: tile.row, col: tile.col });
        setSpectralLanding(null);
        setPendingAbilityId(null);
        setSelectedCoord(null);
        return;
      }
      if (tile.row === spectralLanding.row && tile.col === spectralLanding.col) {
        onMove(selectedCoord, spectralLanding, { row: tile.row, col: tile.col });
        setSpectralLanding(null);
        setPendingAbilityId(null);
        setSelectedCoord(null);
        return;
      }
    }

    if (pendingAbilityId && selectedCoord && selectedPiece) {
      if (pendingAbilityId === 'spectral_leap') {
        const isLegal = legalMoves.some((m) => m.row === tile.row && m.col === tile.col);
        if (isLegal) {
          let hasAdjEnemy = false;
          for (let dr = -1; dr <= 1; dr += 1) {
            for (let dc = -1; dc <= 1; dc += 1) {
              const nr = tile.row + dr;
              const nc = tile.col + dc;
              if (nr < 0 || nr >= 8 || nc < 0 || nc >= 8) continue;
              const adj = activeBoard[nr][nc];
              if ((adj.piece && adj.piece.side !== room.mySide) || adj.veiledEnemy) {
                hasAdjEnemy = true;
              }
            }
          }
          if (hasAdjEnemy) {
            setSpectralLanding({ row: tile.row, col: tile.col });
          } else {
            onMove(selectedCoord, { row: tile.row, col: tile.col }, { row: tile.row, col: tile.col });
            setPendingAbilityId(null);
            setSelectedCoord(null);
          }
          return;
        }
      } else if (isTargetableForAbility(tile)) {
        if (pendingAbilityId === 'mist_veil' && tile.piece) {
          onCastAbility(selectedPiece.id, 'mist_veil', undefined, tile.piece.id);
        } else {
          onCastAbility(selectedPiece.id, pendingAbilityId, {
            row: tile.row,
            col: tile.col,
          });
        }
        setPendingAbilityId(null);
        return;
      }
    }

    if (isMyTurn && selectedCoord && selectedPiece?.side === room.mySide) {
      const isLegal = legalMoves.some((m) => m.row === tile.row && m.col === tile.col);
      if (isLegal) {
        const promotionRank = room.mySide === 'white' ? 0 : 7;
        if (selectedPiece.kind === 'pawn' && tile.row === promotionRank) {
          setPendingPromotionMove({ from: selectedCoord, to: { row: tile.row, col: tile.col } });
          return;
        }
        onMove(selectedCoord, { row: tile.row, col: tile.col });
        setSelectedCoord(null);
        setPendingAbilityId(null);
        return;
      }
    }

    if (tile.piece && tile.piece.side === room.mySide) {
      setSelectedCoord({ row: tile.row, col: tile.col });
      setPendingAbilityId(null);
      setSpectralLanding(null);
    } else {
      setSelectedCoord(null);
      setPendingAbilityId(null);
      setSpectralLanding(null);
    }
  };

  const files = 'abcdefgh';
  const pieceLore = selectedPiece
    ? PIECE_LORE_LIST.find((p) => p.kind === selectedPiece.kind)
    : null;

  const didIWin = room.winnerSide === room.mySide;
  const winnerPlayer = room.players.find((p) => p.side === room.winnerSide);

  return (
    <main className="max-w-[1360px] mx-auto px-4 sm:px-6 py-4 space-y-4">
      {/* Top Tactical HUD */}
      <section className="rounded-xl border border-stone-800 bg-[#13161E] px-4 py-3 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span className="font-display font-bold text-amber-300 whitespace-nowrap">
            Turno {room.turnNumber}
          </span>
          <span className="text-stone-600" aria-hidden="true">
            |
          </span>
          <span className={`font-semibold ${isMyTurn ? 'text-emerald-300' : 'text-stone-300'}`}>
            {room.phase === 'PLAYING'
              ? isMyTurn
                ? 'Tu turno — Comanda tus piezas'
                : `Turno de ${opponent.name}...`
              : 'Duelo finalizado'}
          </span>
          {room.bossPhase2 && room.phase === 'PLAYING' && (
            <span className="text-xs font-semibold text-rose-400">
              · Segunda Fase del Señor de la Ceniza
            </span>
          )}
          {room.inCheckSide === room.mySide && room.phase === 'PLAYING' && (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-400">
              <AlertTriangle className="w-3.5 h-3.5" />
              ¡Tu Señor está amenazado!
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-4 text-sm">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0B0C10] border border-stone-800">
            <button
              type="button"
              onClick={() => setPieceStyle('emblems')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                pieceStyle === 'emblems'
                  ? 'bg-stone-800 text-amber-300'
                  : 'text-stone-400 hover:text-stone-200'
              }`}
            >
              Emblemas
            </button>
            <button
              type="button"
              onClick={() => setPieceStyle('silhouettes')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                pieceStyle === 'silhouettes'
                  ? 'bg-stone-800 text-amber-300'
                  : 'text-stone-400 hover:text-stone-200'
              }`}
            >
              Siluetas
            </button>
          </div>

          <div className="flex items-center gap-2 font-mono-num">
            <Flame className="w-4 h-4 text-amber-400" />
            <span className="text-stone-400">Almas:</span>
            <span className="font-bold text-amber-300">
              {me.souls}/{me.maxSouls}
            </span>
          </div>

          {room.phase === 'PLAYING' && (
            <div className="font-mono-num font-semibold text-stone-200 whitespace-nowrap">
              Tiempo:{' '}
              <span className={secondsLeft <= 10 ? 'text-rose-400' : 'text-amber-300'}>
                {secondsLeft}s
              </span>
            </div>
          )}

          {room.phase === 'FINISHED' && inspectFullBoard && (
            <button
              type="button"
              onClick={() => setInspectFullBoard(false)}
              className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-stone-950 text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              Mostrar Resultado
            </button>
          )}
        </div>
      </section>

      {/* Main Board + Side Inspector & Battle Chronicles */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left/Center: Chessboard */}
        <section className="lg:col-span-7 relative rounded-xl border border-stone-800 bg-[#11141B] p-3 sm:p-5 overflow-hidden">
          <img
            src={ARENA_BACKDROP_SRC}
            alt="Fondo de la Catedral de Ceniza"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-20 pointer-events-none"
          />

          <div className="relative z-10 space-y-3">
            {/* Opponent Bar */}
            <div className="flex items-center justify-between gap-2 text-xs text-stone-300 px-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-stone-100">{opponent.name}</span>
                <span className="text-stone-500">·</span>
                <span className="text-stone-400">{COVENANT_CATALOG[opponent.covenant].name}</span>
                {!opponent.connected && !opponent.isBot && (
                  <span className="text-amber-300">· Reconectando</span>
                )}
              </div>
              <div className="flex items-center gap-1">
                {(room.mySide === 'white' ? room.capturedByBlack : room.capturedByWhite).map(
                  (kind: PieceKind, i: number) => (
                    <ChessPieceIcon
                      key={`${kind}_${i}`}
                      kind={kind}
                      side={room.mySide}
                      className="w-4 h-4 opacity-85"
                    />
                  )
                )}
              </div>
            </div>

            {/* 8x8 Board */}
            <div className="mx-auto max-w-[580px] aspect-square rounded-lg overflow-hidden border-2 border-stone-700/80 shadow-2xl grid grid-cols-8 grid-rows-8">
              {rowIndices.map((r) =>
                colIndices.map((c) => {
                  const tile = activeBoard[r][c];
                  const isDarkSquare = (r + c) % 2 === 1;
                  const isSelected = selectedCoord?.row === r && selectedCoord?.col === c;
                  const isLegalDest = legalMoves.some((m) => m.row === r && m.col === c);
                  const isAbilityTarget = isTargetableForAbility(tile);
                  const isLastMove =
                    (room.lastMoveFrom?.row === r && room.lastMoveFrom?.col === c) ||
                    (room.lastMoveTo?.row === r && room.lastMoveTo?.col === c);
                  const isSpectralAdj =
                    spectralLanding &&
                    Math.abs(spectralLanding.row - r) <= 1 &&
                    Math.abs(spectralLanding.col - c) <= 1 &&
                    ((tile.piece && tile.piece.side !== room.mySide) || tile.veiledEnemy);
                  const tileCues = activeCues.filter((cue) => cue.row === r && cue.col === c);

                  return (
                    <button
                      key={`${r}_${c}`}
                      type="button"
                      onClick={() => handleTileClick(tile)}
                      aria-label={`Casilla ${files[c]}${8 - r}`}
                      className={`relative flex items-center justify-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 cursor-pointer ${
                        isDarkSquare
                          ? 'bg-gradient-to-br from-[#171A23] to-[#11141B]'
                          : 'bg-gradient-to-br from-[#2B3140] to-[#222734]'
                      } ${isSelected ? 'ring-2 ring-inset ring-amber-400 bg-amber-900/35' : ''} ${
                        isLastMove && !isSelected ? 'ring-1 ring-inset ring-amber-500/45' : ''
                      } ${
                        isAbilityTarget || isSpectralAdj
                          ? 'ring-2 ring-inset ring-emerald-400 bg-emerald-950/50'
                          : ''
                      }`}
                    >
                      {c === colIndices[0] && (
                        <span className="pointer-events-none absolute top-0.5 left-1 text-[9px] font-mono-num text-stone-400/70">
                          {8 - r}
                        </span>
                      )}
                      {r === rowIndices[7] && (
                        <span className="pointer-events-none absolute bottom-0.5 right-1 text-[9px] font-mono-num text-stone-400/70">
                          {files[c]}
                        </span>
                      )}

                      {tile.visibility === 'hidden' && (
                        <div className="absolute inset-0 fog-gate-pattern pointer-events-none flex items-center justify-center">
                          <div className="w-full h-full opacity-35 animate-mist-drift bg-[radial-gradient(circle_at_50%_50%,rgba(148,163,184,0.28),transparent_70%)]" />
                        </div>
                      )}

                      {tile.visibility === 'mist' && (
                        <div className="absolute inset-0 mist-veil-pattern pointer-events-none animate-mist-drift" />
                      )}

                      {tile.bonfireSide && (
                        <Flame
                          className={`absolute top-1 right-1 w-3.5 h-3.5 z-20 ${
                            tile.bonfireSide === 'white' ? 'text-amber-400' : 'text-rose-400'
                          }`}
                        />
                      )}
                      {tile.beaconSide && !tile.bonfireSide && (
                        <Sparkles className="absolute top-1 right-1 w-3 h-3 z-20 text-amber-300/80" />
                      )}

                      {tile.piece && (
                        <div className="relative z-10 flex items-center justify-center">
                          {pieceStyle === 'emblems' ? (
                            <ChessPiecePortrait
                              kind={tile.piece.kind}
                              side={tile.piece.side}
                              className="w-9 h-9 sm:w-12 sm:h-12"
                              showCornerGlyph
                              dimmed={tile.piece.shroudTurns > 0}
                            />
                          ) : (
                            <ChessPieceIcon
                              kind={tile.piece.kind}
                              side={tile.piece.side}
                              className={`w-8 h-8 sm:w-10 sm:h-10 ${
                                tile.piece.shroudTurns > 0 ? 'opacity-65' : ''
                              }`}
                            />
                          )}
                          {tile.piece.shieldTurns > 0 && (
                            <span
                              title="Escudo activo"
                              className="absolute -bottom-1 -right-1 bg-[#0B0C10] rounded-full p-0.5 border border-sky-400 z-20"
                            >
                              <Shield className="w-2.5 h-2.5 text-sky-400" />
                            </span>
                          )}
                          {tile.piece.stunTurns > 0 && (
                            <span
                              title="Aturdido"
                              className="absolute -top-1 -left-1 bg-[#0B0C10] rounded-full p-0.5 border border-rose-400 z-20"
                            >
                              <Zap className="w-2.5 h-2.5 text-rose-400" />
                            </span>
                          )}
                          {tile.piece.shroudTurns > 0 && (
                            <span
                              title="Oculto en Velo de Niebla"
                              className="absolute -top-1 -right-1 bg-[#0B0C10] rounded-full p-0.5 border border-stone-400 z-20"
                            >
                              <EyeOff className="w-2.5 h-2.5 text-stone-300" />
                            </span>
                          )}
                        </div>
                      )}

                      {!tile.piece && tile.veiledEnemy && (
                        <div className="relative z-10 flex items-center justify-center">
                          <VeiledMistPiece className="w-8 h-8 sm:w-10 sm:h-10 animate-mist-drift" />
                        </div>
                      )}

                      {isLegalDest && !isAbilityTarget && (
                        <div
                          className={`pointer-events-none absolute z-20 ${
                            tile.piece || tile.veiledEnemy
                              ? 'inset-1 rounded-md border-2 border-rose-500/90'
                              : 'w-3 h-3 rounded-full bg-amber-400/80'
                          }`}
                        />
                      )}

                      {tileCues.map((cue) => (
                        <div
                          key={cue.id}
                          className="pointer-events-none absolute left-1/2 top-0 z-30 whitespace-nowrap bg-[#0B0C10]/95 border border-amber-500/60 px-2 py-0.5 rounded text-[11px] font-bold text-amber-200 animate-float-up"
                        >
                          {cue.label}
                        </div>
                      ))}
                    </button>
                  );
                })
              )}
            </div>

            {/* Player Bar */}
            <div className="flex items-center justify-between gap-2 text-xs text-stone-300 px-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-stone-100">{me.name} (Tú)</span>
                <span className="text-stone-500">·</span>
                <span className="text-amber-300">{COVENANT_CATALOG[me.covenant].name}</span>
              </div>
              <div className="flex items-center gap-1">
                {(room.mySide === 'white' ? room.capturedByWhite : room.capturedByBlack).map(
                  (kind: PieceKind, i: number) => (
                    <ChessPieceIcon
                      key={`${kind}_${i}`}
                      kind={kind}
                      side={room.mySide === 'white' ? 'black' : 'white'}
                      className="w-4 h-4 opacity-85"
                    />
                  )
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Right Side: Piece Ability Deck & Battle Chronicles */}
        <aside className="lg:col-span-5 space-y-4">
          {/* Selected Piece & Abilities */}
          <div className="rounded-xl border border-stone-800 bg-[#13161E] p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-stone-800 pb-3">
              <h2 className="font-display text-base font-bold text-stone-100">
                Habilidades de Pieza
              </h2>
              <span className="text-xs font-mono-num text-stone-400">
                {room.abilityUsedThisTurn ? 'Habilidad usada este turno' : '1 habilidad / turno'}
              </span>
            </div>

            {spectralLanding && (
              <div className="p-3 rounded-lg bg-emerald-950/50 border border-emerald-500/50 text-xs text-emerald-200 flex items-center justify-between gap-2">
                <span>
                  Salto Espectral: haz clic en un enemigo adyacente iluminado para aturdirlo (o en la
                  casilla destino para omitir).
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSpectralLanding(null);
                    setPendingAbilityId(null);
                  }}
                  className="p-1 text-stone-300 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {pendingAbilityId && !spectralLanding && (
              <div className="p-3 rounded-lg bg-amber-950/50 border border-amber-500/50 text-xs text-amber-200 flex items-center justify-between gap-2">
                <span>
                  {pendingAbilityId === 'guiding_light'
                    ? 'Haz clic en cualquier casilla del tablero para disipar la niebla (3×3).'
                    : pendingAbilityId === 'mist_veil'
                      ? 'Haz clic en una pieza aliada para envolverla en Velo de Niebla.'
                      : pendingAbilityId === 'kindle_bonfire'
                        ? 'Haz clic en una casilla vacía adyacente a tu Rey para encender la Hoguera.'
                        : pendingAbilityId === 'chaos_flame'
                          ? 'Haz clic en un enemigo visible en línea de Reina para lanzar Fuego del Caos.'
                          : 'Selecciona la casilla de destino para el Salto Espectral del Caballo.'}
                </span>
                <button
                  type="button"
                  onClick={() => setPendingAbilityId(null)}
                  className="px-2 py-1 rounded bg-stone-800 hover:bg-stone-700 text-stone-200 cursor-pointer shrink-0"
                >
                  Cancelar
                </button>
              </div>
            )}

            {selectedPiece && selectedPiece.side === room.mySide && pieceLore ? (
              <div className="space-y-3">
                <div className="flex items-center gap-3.5">
                  <ChessPiecePortrait
                    kind={selectedPiece.kind}
                    side={selectedPiece.side}
                    className="w-12 h-12"
                    showCornerGlyph
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-stone-100">
                      {selectedPiece.side === 'white'
                        ? pieceLore.titleWhite
                        : pieceLore.titleBlack}
                    </div>
                    <div className="text-xs text-stone-400">
                      {pieceLore.role}
                      {selectedPiece.shieldTurns > 0 && ` · Escudo (${selectedPiece.shieldTurns}t)`}
                      {selectedPiece.stunTurns > 0 && ` · Aturdido (${selectedPiece.stunTurns}t)`}
                      {selectedPiece.shroudTurns > 0 && ` · En Niebla (${selectedPiece.shroudTurns}t)`}
                    </div>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {availableAbilities.map((ab) => {
                    const cost = getEffectiveSoulCost(ab.id, me.covenant);
                    const affordable = me.souls >= cost;
                    const disabled =
                      !isMyTurn ||
                      room.abilityUsedThisTurn ||
                      !affordable ||
                      selectedPiece.stunTurns > 0;
                    const active = pendingAbilityId === ab.id;

                    return (
                      <button
                        key={ab.id}
                        type="button"
                        disabled={disabled}
                        onClick={() => handleAbilityButton(ab.id)}
                        className={`w-full text-left p-3.5 rounded-lg border transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                          active
                            ? 'bg-amber-600/20 border-amber-400'
                            : 'bg-[#0B0C10]/85 border-stone-800 hover:border-stone-600'
                        }`}
                      >
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-sm font-semibold text-stone-100">{ab.name}</span>
                          <span className="text-xs font-mono-num text-amber-300 shrink-0">
                            {cost} Almas
                          </span>
                        </div>
                        <p className="text-xs text-stone-400 mt-1 leading-relaxed">
                          {ab.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="py-5 text-center text-xs text-stone-400">
                Selecciona una de tus piezas en el tablero para ver sus movimientos y activar su
                habilidad de ceniza.
              </div>
            )}
          </div>

          {/* Crónicas de Batalla (Real-time Turn & Ability Log) */}
          <div
            aria-label="Crónicas de Batalla"
            className="rounded-xl border border-stone-800 bg-[#13161E] p-5 flex flex-col max-h-[340px]"
          >
            <div className="pb-3 border-b border-stone-800 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ScrollText className="w-4 h-4 text-amber-400 shrink-0" />
                  <h2 className="font-display text-base font-bold text-stone-100">
                    Crónicas de Batalla
                  </h2>
                </div>
                <span className="text-xs font-mono-num text-stone-400">
                  T{room.turnNumber} · {me.abilitiesUsed + opponent.abilitiesUsed} hab.
                </span>
              </div>

              <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0B0C10] border border-stone-800">
                <button
                  type="button"
                  onClick={() => setLogFilter('all')}
                  className={`flex-1 px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    logFilter === 'all'
                      ? 'bg-stone-800 text-stone-100'
                      : 'text-stone-400 hover:text-stone-200'
                  }`}
                >
                  Todas
                </button>
                <button
                  type="button"
                  onClick={() => setLogFilter('abilities')}
                  className={`flex-1 px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    logFilter === 'abilities'
                      ? 'bg-stone-800 text-amber-300'
                      : 'text-stone-400 hover:text-stone-200'
                  }`}
                >
                  Habilidades
                </button>
                <button
                  type="button"
                  onClick={() => setLogFilter('captures')}
                  className={`flex-1 px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    logFilter === 'captures'
                      ? 'bg-stone-800 text-rose-300'
                      : 'text-stone-400 hover:text-stone-200'
                  }`}
                >
                  Capturas
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto pt-3 space-y-2.5 pr-1">
              {filteredLogs.length === 0 ? (
                <p className="text-xs text-stone-500 text-center py-4">
                  No hay eventos en esta categoría todavía.
                </p>
              ) : (
                filteredLogs.map((entry) => {
                  const toneLabel =
                    entry.tone === 'capture'
                      ? 'Captura'
                      : entry.tone === 'ability'
                        ? entry.abilityName ?? 'Habilidad'
                        : entry.tone === 'mist'
                          ? entry.abilityName ?? 'Niebla'
                          : entry.tone === 'move'
                            ? 'Movimiento'
                            : 'Crisol';

                  const toneColor =
                    entry.tone === 'capture'
                      ? 'text-rose-300'
                      : entry.tone === 'ability'
                        ? 'text-amber-300'
                        : entry.tone === 'mist'
                          ? 'text-sky-300'
                          : 'text-stone-300';

                  return (
                    <div
                      key={entry.id}
                      className="text-xs leading-relaxed border-b border-stone-800/50 pb-2.5 last:border-none space-y-0.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-mono-num text-stone-400">
                          Turno {entry.turnNumber} ·{' '}
                          <strong className="text-stone-200 font-sans">{entry.actorName}</strong>
                        </span>
                        <span className={`font-semibold ${toneColor}`}>{toneLabel}</span>
                      </div>
                      <div className="text-stone-300">{entry.message}</div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </aside>
      </div>

      {/* Pawn Promotion Picker Modal */}
      {pendingPromotionMove && (
        <div className="fixed inset-0 z-40 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl border border-amber-500/50 bg-[#13161E] p-6 space-y-4">
            <div className="space-y-1">
              <h2 className="font-display text-xl font-bold text-stone-100">
                Ascensión del Hueco
              </h2>
              <p className="text-xs text-stone-400">
                Tu peón alcanzó la retaguardia enemiga. Elige en qué campeón se transforma:
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {(['queen', 'rook', 'knight', 'bishop'] as const).map((kind) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() => {
                    onMove(pendingPromotionMove.from, pendingPromotionMove.to, undefined, kind);
                    setPendingPromotionMove(null);
                    setSelectedCoord(null);
                  }}
                  className="flex items-center gap-3 p-3 rounded-lg bg-[#0B0C10] border border-stone-800 hover:border-amber-400 transition-colors cursor-pointer"
                >
                  <ChessPiecePortrait kind={kind} side={room.mySide} className="w-10 h-10" />
                  <span className="text-sm font-semibold text-stone-100">
                    {PIECE_NAMES_ES[kind]}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Victory / Defeat Modal */}
      {room.phase === 'FINISHED' && !inspectFullBoard && (
        <div className="fixed inset-0 z-40 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-xl border border-stone-700 bg-[#13161E] p-6 sm:p-8 space-y-6">
            <div className="text-center space-y-2">
              <div
                className={`text-xs font-semibold uppercase tracking-widest ${
                  didIWin ? 'text-amber-400' : 'text-rose-400'
                }`}
              >
                {didIWin ? 'Señor Enemigo Abatido' : 'Has Muerto'}
              </div>
              <h2 className="font-display text-3xl font-bold text-stone-50">
                {didIWin ? '¡Victoria de Ceniza!' : `${winnerPlayer?.name ?? 'El rival'} triunfa`}
              </h2>
              <p className="text-sm text-stone-400">
                {room.winReason ?? `Duelo concluido en ${room.turnNumber} turnos.`}
              </p>
            </div>

            <div className="rounded-lg border border-stone-800 bg-[#0B0C10] p-4 space-y-3">
              {room.players.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between text-sm border-b border-stone-800/70 pb-2 last:border-none last:pb-0"
                >
                  <span className="font-semibold text-stone-100">
                    {p.name} {p.side === room.mySide ? '(Tú)' : ''}
                  </span>
                  <span className="font-mono-num text-xs text-stone-300">
                    Capturas: {p.captures} · Habilidades: {p.abilitiesUsed}
                  </span>
                </div>
              ))}
            </div>

            {room.revealedBoard && (
              <button
                type="button"
                onClick={() => setInspectFullBoard(true)}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-stone-900 hover:bg-stone-800 border border-stone-700 text-xs font-semibold text-stone-200 transition-colors cursor-pointer"
              >
                <Eye className="w-4 h-4" />
                Inspeccionar Tablero Completo (Sin Niebla)
              </button>
            )}

            <div className="flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                disabled={me.rematchReady}
                onClick={onRematch}
                className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-amber-600 hover:bg-amber-500 text-stone-950 text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50"
              >
                <RotateCcw className="w-4 h-4" />
                {me.rematchReady ? 'Esperando al Rival...' : 'Jugar Revancha'}
              </button>
              <button
                type="button"
                onClick={onLeaveRoom}
                className="flex-1 px-5 py-3 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-100 text-sm font-semibold transition-colors cursor-pointer"
              >
                Volver al Vestíbulo
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
