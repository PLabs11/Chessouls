import type { ClientRoomState, CovenantId, PieceKind } from '../shared/gameTypes';

export type AshFeatId =
  | 'first_flame'
  | 'slayer_10'
  | 'royal_guard'
  | 'soul_weaver'
  | 'covenant_master'
  | 'abyss_survivor';

export interface AshFeatSpec {
  id: AshFeatId;
  title: string;
  description: string;
  target: number;
  unitLabel: string;
}

export interface AshFeatsProgress {
  totalWins: number;
  totalCaptures: number;
  totalAbilitiesUsed: number;
  wonWithoutLosingRoyal: boolean;
  wonCovenants: CovenantId[];
  defeatedBot: boolean;
  unlockedAt: Partial<Record<AshFeatId, string>>;
  processedMatchIds: string[];
}

export const ASH_FEATS_STORAGE_KEY = 'cronicas_ash_feats_v1';

export const ASH_FEATS_LIST: AshFeatSpec[] = [
  {
    id: 'first_flame',
    title: 'Primera Llama Encendida',
    description: 'Alza la victoria en tu primer duelo del Crisol.',
    target: 1,
    unitLabel: 'victoria',
  },
  {
    id: 'slayer_10',
    title: 'Segador de Ceniza',
    description: 'Derrota a 10 enemigos acumulando capturas en batalla.',
    target: 10,
    unitLabel: 'enemigos',
  },
  {
    id: 'royal_guard',
    title: 'Guardia Real Intacta',
    description: 'Gana un duelo sin perder ninguna pieza real (Dama, Torre, Alfil o Caballo).',
    target: 1,
    unitLabel: 'hazaña',
  },
  {
    id: 'soul_weaver',
    title: 'Tejedor de Almas',
    description: 'Desata 15 habilidades de ceniza en combate.',
    target: 15,
    unitLabel: 'habilidades',
  },
  {
    id: 'covenant_master',
    title: 'Señor de los Juramentos',
    description: 'Consigue al menos 1 victoria con cada uno de los 3 Juramentos.',
    target: 3,
    unitLabel: 'juramentos',
  },
  {
    id: 'abyss_survivor',
    title: 'Vencedor del Señor de la Ceniza',
    description: 'Derrota al Señor de la Ceniza (IA) en el tablero.',
    target: 1,
    unitLabel: 'victoria',
  },
];

const VALID_COVENANTS = new Set<CovenantId>(['sunlight', 'darkmoon', 'chaos']);
const VALID_FEAT_IDS = new Set<AshFeatId>(ASH_FEATS_LIST.map((f) => f.id));
const ROYAL_PIECE_KINDS = new Set<PieceKind>(['queen', 'rook', 'bishop', 'knight', 'king']);

export function createEmptyAshFeats(): AshFeatsProgress {
  return {
    totalWins: 0,
    totalCaptures: 0,
    totalAbilitiesUsed: 0,
    wonWithoutLosingRoyal: false,
    wonCovenants: [],
    defeatedBot: false,
    unlockedAt: {},
    processedMatchIds: [],
  };
}

export function loadAshFeats(): AshFeatsProgress {
  try {
    const raw = window.localStorage.getItem(ASH_FEATS_STORAGE_KEY);
    if (!raw) return createEmptyAshFeats();
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return createEmptyAshFeats();

    const wonCovenants = Array.isArray(parsed.wonCovenants)
      ? Array.from(
          new Set(
            parsed.wonCovenants.filter(
              (c): c is CovenantId => typeof c === 'string' && VALID_COVENANTS.has(c as CovenantId)
            )
          )
        )
      : [];

    const unlockedAt: Partial<Record<AshFeatId, string>> = {};
    if (parsed.unlockedAt && typeof parsed.unlockedAt === 'object') {
      for (const [key, value] of Object.entries(parsed.unlockedAt as Record<string, unknown>)) {
        if (VALID_FEAT_IDS.has(key as AshFeatId) && typeof value === 'string') {
          unlockedAt[key as AshFeatId] = value;
        }
      }
    }

    const processedMatchIds = Array.isArray(parsed.processedMatchIds)
      ? parsed.processedMatchIds.filter((id): id is string => typeof id === 'string').slice(0, 50)
      : [];

    return {
      totalWins: typeof parsed.totalWins === 'number' && parsed.totalWins >= 0 ? parsed.totalWins : 0,
      totalCaptures:
        typeof parsed.totalCaptures === 'number' && parsed.totalCaptures >= 0
          ? parsed.totalCaptures
          : 0,
      totalAbilitiesUsed:
        typeof parsed.totalAbilitiesUsed === 'number' && parsed.totalAbilitiesUsed >= 0
          ? parsed.totalAbilitiesUsed
          : 0,
      wonWithoutLosingRoyal: Boolean(parsed.wonWithoutLosingRoyal),
      wonCovenants,
      defeatedBot: Boolean(parsed.defeatedBot),
      unlockedAt,
      processedMatchIds,
    };
  } catch {
    return createEmptyAshFeats();
  }
}

export function saveAshFeats(progress: AshFeatsProgress): void {
  try {
    window.localStorage.setItem(ASH_FEATS_STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function resetAshFeats(): AshFeatsProgress {
  const empty = createEmptyAshFeats();
  saveAshFeats(empty);
  return empty;
}

export function getFeatStatus(
  feat: AshFeatSpec,
  progress: AshFeatsProgress
): {
  current: number;
  target: number;
  unlocked: boolean;
  unlockedAt: string | null;
  percent: number;
} {
  let rawCurrent = 0;
  switch (feat.id) {
    case 'first_flame':
      rawCurrent = progress.totalWins;
      break;
    case 'slayer_10':
      rawCurrent = progress.totalCaptures;
      break;
    case 'royal_guard':
      rawCurrent = progress.wonWithoutLosingRoyal ? 1 : 0;
      break;
    case 'soul_weaver':
      rawCurrent = progress.totalAbilitiesUsed;
      break;
    case 'covenant_master':
      rawCurrent = progress.wonCovenants.length;
      break;
    case 'abyss_survivor':
      rawCurrent = progress.defeatedBot ? 1 : 0;
      break;
  }

  const unlockedAt = progress.unlockedAt[feat.id] ?? null;
  const unlocked = Boolean(unlockedAt) || rawCurrent >= feat.target;
  const current = Math.min(feat.target, rawCurrent);
  const percent = Math.min(100, Math.round((current / feat.target) * 100));

  return {
    current,
    target: feat.target,
    unlocked,
    unlockedAt,
    percent,
  };
}

export function recordMatchForFeats(
  current: AshFeatsProgress,
  room: ClientRoomState
): {
  nextProgress: AshFeatsProgress;
  newlyUnlocked: AshFeatSpec[];
} {
  if (room.phase !== 'FINISHED') {
    return { nextProgress: current, newlyUnlocked: [] };
  }

  const finishedIso = room.finishedAt ?? new Date().toISOString();
  const matchKey = `${room.roomId}_${finishedIso}`;
  if (current.processedMatchIds.includes(matchKey)) {
    return { nextProgress: current, newlyUnlocked: [] };
  }

  const me = room.players.find((p) => p.side === room.mySide);
  const didWin = room.winnerSide === room.mySide;
  const myLostPieces = room.mySide === 'white' ? room.capturedByBlack : room.capturedByWhite;
  const lostAnyRoyal = myLostPieces.some((kind) => ROYAL_PIECE_KINDS.has(kind));

  const nextCovenants =
    didWin && me?.covenant && !current.wonCovenants.includes(me.covenant)
      ? [...current.wonCovenants, me.covenant]
      : current.wonCovenants;

  const updated: AshFeatsProgress = {
    totalWins: current.totalWins + (didWin ? 1 : 0),
    totalCaptures: current.totalCaptures + Math.max(0, me?.captures ?? 0),
    totalAbilitiesUsed: current.totalAbilitiesUsed + Math.max(0, me?.abilitiesUsed ?? 0),
    wonWithoutLosingRoyal: current.wonWithoutLosingRoyal || (didWin && !lostAnyRoyal),
    wonCovenants: nextCovenants,
    defeatedBot: current.defeatedBot || (didWin && room.isPractice),
    unlockedAt: { ...current.unlockedAt },
    processedMatchIds: [matchKey, ...current.processedMatchIds].slice(0, 50),
  };

  const newlyUnlocked: AshFeatSpec[] = [];
  for (const feat of ASH_FEATS_LIST) {
    const status = getFeatStatus(feat, updated);
    if (status.unlocked && !updated.unlockedAt[feat.id]) {
      updated.unlockedAt[feat.id] = finishedIso;
      newlyUnlocked.push(feat);
    }
  }

  return { nextProgress: updated, newlyUnlocked };
}
