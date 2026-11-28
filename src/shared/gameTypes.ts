export type PieceSide = 'white' | 'black';

export type PieceKind = 'pawn' | 'rook' | 'knight' | 'bishop' | 'queen' | 'king';

export type CovenantId = 'sunlight' | 'darkmoon' | 'chaos';

export interface CovenantSpec {
  id: CovenantId;
  name: string;
  shortBonus: string;
  description: string;
}

export type AbilityId =
  | 'hollow_shield'
  | 'iron_bastion'
  | 'spectral_leap'
  | 'guiding_light'
  | 'mist_veil'
  | 'chaos_flame'
  | 'kindle_bonfire';

export interface AbilitySpec {
  id: AbilityId;
  pieceKind: PieceKind;
  name: string;
  soulCost: number;
  mode: 'instant_self' | 'select_square' | 'select_ally' | 'move_override';
  shortTag: string;
  description: string;
}

export interface PieceLore {
  kind: PieceKind;
  titleWhite: string;
  titleBlack: string;
  role: string;
  abilityId: AbilityId;
}

export interface ChessPiece {
  id: string;
  side: PieceSide;
  kind: PieceKind;
  hasMoved: boolean;
  shieldTurns: number;
  stunTurns: number;
  shroudTurns: number;
}

export type TileVisibility = 'clear' | 'mist' | 'hidden';

export interface Bonfire {
  id: string;
  side: PieceSide;
  row: number;
  col: number;
}

export interface Beacon {
  id: string;
  side: PieceSide;
  row: number;
  col: number;
  turnsLeft: number;
}

export interface VisibleTile {
  row: number;
  col: number;
  visibility: TileVisibility;
  piece: ChessPiece | null;
  veiledEnemy: boolean;
  bonfireSide: PieceSide | null;
  beaconSide: PieceSide | null;
}

export interface BoardCoord {
  row: number;
  col: number;
}

export interface PlayerInfo {
  id: string;
  name: string;
  side: PieceSide;
  covenant: CovenantId;
  isBot: boolean;
  connected: boolean;
  souls: number;
  maxSouls: number;
  captures: number;
  abilitiesUsed: number;
  rematchReady: boolean;
}

export type RoomPhase = 'WAITING' | 'PLAYING' | 'FINISHED';

export interface CombatLogEntry {
  id: string;
  turnNumber: number;
  actorName: string;
  actorSide?: PieceSide;
  abilityName?: string;
  message: string;
  tone: 'move' | 'capture' | 'ability' | 'mist' | 'system';
}

export interface VisualCue {
  id: string;
  row: number;
  col: number;
  label: string;
  tone: 'damage' | 'shield' | 'ability' | 'mist';
}

export interface ClientRoomState {
  roomId: string;
  roomName: string;
  isPrivate: boolean;
  isPractice: boolean;
  phase: RoomPhase;
  bossPhase2: boolean;
  turnNumber: number;
  currentTurnSide: PieceSide;
  abilityUsedThisTurn: boolean;
  mySide: PieceSide;
  players: PlayerInfo[];
  board: VisibleTile[][];
  revealedBoard: VisibleTile[][] | null;
  capturedByWhite: PieceKind[];
  capturedByBlack: PieceKind[];
  inCheckSide: PieceSide | null;
  lastMoveFrom: BoardCoord | null;
  lastMoveTo: BoardCoord | null;
  turnDeadline: number | null;
  winnerSide: PieceSide | null;
  winReason: string | null;
  finishedAt: string | null;
  logs: CombatLogEntry[];
}

export interface MatchHistoryEntry {
  id: string;
  roomId: string;
  opponentName: string;
  result: 'Victoria' | 'Derrota';
  turns: number;
  isPractice: boolean;
  finishedAt: string;
}

export interface LobbyRoomSummary {
  roomId: string;
  roomName: string;
  hostName: string;
  playerCount: number;
  maxPlayers: number;
  phase: RoomPhase;
}

export type ClientMessage =
  | { type: 'auth:hello'; playerId?: string; name: string }
  | { type: 'queue:join'; covenant?: CovenantId }
  | { type: 'queue:leave' }
  | { type: 'room:create'; roomName?: string; isPrivate?: boolean; covenant?: CovenantId }
  | { type: 'room:create_practice'; covenant?: CovenantId }
  | { type: 'room:join'; roomId: string; covenant?: CovenantId }
  | { type: 'room:leave' }
  | {
      type: 'chess:move';
      from: BoardCoord;
      to: BoardCoord;
      promotion?: PieceKind;
      spectralStunTarget?: BoardCoord;
    }
  | {
      type: 'chess:ability';
      pieceId: string;
      abilityId: AbilityId;
      targetCoord?: BoardCoord;
      targetPieceId?: string;
    }
  | { type: 'room:rematch' };

export type ServerMessage =
  | {
      type: 'session:ready';
      playerId: string;
      playerName: string;
      onlineCount: number;
      inQueue: boolean;
      openRooms: LobbyRoomSummary[];
      room: ClientRoomState | null;
    }
  | {
      type: 'lobby:update';
      onlineCount: number;
      openRooms: LobbyRoomSummary[];
    }
  | {
      type: 'queue:status';
      inQueue: boolean;
    }
  | {
      type: 'room:state';
      room: ClientRoomState;
      cues?: VisualCue[];
    }
  | {
      type: 'room:closed';
      reason: string;
    }
  | {
      type: 'error:notice';
      message: string;
    };

export const COVENANT_CATALOG: Record<CovenantId, CovenantSpec> = {
  sunlight: {
    id: 'sunlight',
    name: 'Guerrero de la Luz Solar',
    shortBonus: '4 Almas iniciales · Visión -1 Alma',
    description:
      'Inicias el combate con 4 Almas. Luz Guiadora y Encender Hoguera cuestan 1 Alma menos para disipar la niebla rival.',
  },
  darkmoon: {
    id: 'darkmoon',
    name: 'Espada de la Luna Oscura',
    shortBonus: '+1 turno de Niebla/Escudo · Dama velada',
    description:
      'Tu Dama comienza envuelta en Velo de Niebla (2t), y tus habilidades Velo de Niebla y Escudo Hueco duran 1 turno adicional.',
  },
  chaos: {
    id: 'chaos',
    name: 'Siervo del Caos',
    shortBonus: '+3 Almas por captura · Asedio -1 Alma',
    description:
      'Obtienes +3 Almas por cada captura en lugar de +2, y Fuego del Caos y Muralla de Anor cuestan 1 Alma menos.',
  },
};

export const COVENANT_LIST: CovenantSpec[] = [
  COVENANT_CATALOG.sunlight,
  COVENANT_CATALOG.darkmoon,
  COVENANT_CATALOG.chaos,
];

export const ABILITY_CATALOG: Record<AbilityId, AbilitySpec> = {
  hollow_shield: {
    id: 'hollow_shield',
    pieceKind: 'pawn',
    name: 'Escudo Hueco',
    soulCost: 2,
    mode: 'instant_self',
    shortTag: '2 Almas · Bloquea 1 captura',
    description:
      'Alza un escudo oxidado durante 2 turnos rivales. Si un enemigo intenta capturar este peón, el escudo absorbe el golpe y el atacante rebota.',
  },
  iron_bastion: {
    id: 'iron_bastion',
    pieceKind: 'rook',
    name: 'Muralla de Anor',
    soulCost: 3,
    mode: 'instant_self',
    shortTag: '3 Almas · Escudo + Visión de Cruz',
    description:
      'Otorga Escudo a la Torre por 2 turnos y dispara una baliza de visión que disipa toda la niebla en su fila y columna.',
  },
  spectral_leap: {
    id: 'spectral_leap',
    pieceKind: 'knight',
    name: 'Salto Espectral',
    soulCost: 3,
    mode: 'move_override',
    shortTag: '3 Almas · Disipa Niebla + Aturde',
    description:
      'Activa este poder antes de mover al Caballo: al aterrizar disipa un área 3×3 de niebla y aturde a un enemigo adyacente por 1 turno.',
  },
  guiding_light: {
    id: 'guiding_light',
    pieceKind: 'bishop',
    name: 'Luz Guiadora',
    soulCost: 2,
    mode: 'select_square',
    shortTag: '2 Almas · Revela Niebla 3×3',
    description:
      'Conjura una llama sagrada sobre cualquier casilla del tablero para disipar la niebla en un radio 3×3 durante 3 rondas.',
  },
  mist_veil: {
    id: 'mist_veil',
    pieceKind: 'bishop',
    name: 'Velo de Niebla',
    soulCost: 3,
    mode: 'select_ally',
    shortTag: '3 Almas · Oculta pieza aliada',
    description:
      'Envuelve una pieza aliada en neblina del Abismo por 2 turnos: el rival solo verá una silueta difusa en la bruma aunque esté a su alcance.',
  },
  chaos_flame: {
    id: 'chaos_flame',
    pieceKind: 'queen',
    name: 'Fuego del Caos',
    soulCost: 4,
    mode: 'select_square',
    shortTag: '4 Almas · Impacto a distancia',
    description:
      'Lanza piromancia oscura contra un enemigo visible en línea de Reina (consume el turno): rompe su Escudo o lo aturde; si ya estaba aturdido, lo destruye.',
  },
  kindle_bonfire: {
    id: 'kindle_bonfire',
    pieceKind: 'king',
    name: 'Encender Hoguera',
    soulCost: 3,
    mode: 'select_square',
    shortTag: '3 Almas · Visión 3×3 + Escudo',
    description:
      'Prende una Hoguera en una casilla vacía adyacente que otorga visión permanente 3×3 hasta que un rival la apague, y concede Escudo al Rey.',
  },
};

export function getEffectiveSoulCost(abilityId: AbilityId, covenant: CovenantId): number {
  const base = ABILITY_CATALOG[abilityId].soulCost;
  if (covenant === 'sunlight' && (abilityId === 'guiding_light' || abilityId === 'kindle_bonfire')) {
    return Math.max(1, base - 1);
  }
  if (covenant === 'chaos' && (abilityId === 'chaos_flame' || abilityId === 'iron_bastion')) {
    return Math.max(1, base - 1);
  }
  return base;
}

export const PIECE_LORE_LIST: PieceLore[] = [
  {
    kind: 'pawn',
    titleWhite: 'Soldado Hueco',
    titleBlack: 'Esqueleto Errante',
    role: 'Vanguardia desechable',
    abilityId: 'hollow_shield',
  },
  {
    kind: 'rook',
    titleWhite: 'Centinela de Anor',
    titleBlack: 'Gólem de Obsidiana',
    role: 'Bastión y Visión Axial',
    abilityId: 'iron_bastion',
  },
  {
    kind: 'knight',
    titleWhite: 'Caballero Plateado',
    titleBlack: 'Jinete del Abismo',
    role: 'Incursión y Aturdimiento',
    abilityId: 'spectral_leap',
  },
  {
    kind: 'bishop',
    titleWhite: 'Clérigo del Sol',
    titleBlack: 'Brujo de Oolacile',
    role: 'Control de Niebla y Luz',
    abilityId: 'guiding_light',
  },
  {
    kind: 'queen',
    titleWhite: 'Guardiana del Fuego',
    titleBlack: 'Bailarina Boreal',
    role: 'Piromancia y Asedio',
    abilityId: 'chaos_flame',
  },
  {
    kind: 'king',
    titleWhite: 'Heredero de la Llama',
    titleBlack: 'Señor de la Ceniza',
    role: 'Nexo de Hogueras (Objetivo)',
    abilityId: 'kindle_bonfire',
  },
];

export const PIECE_NAMES_ES: Record<PieceKind, string> = {
  pawn: 'Hueco',
  rook: 'Centinela',
  knight: 'Jinete',
  bishop: 'Clérigo',
  queen: 'Dama',
  king: 'Señor de Ceniza',
};
