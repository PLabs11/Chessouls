import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import {
  appendChessLog,
  createInitialGrid,
  endTurnAndTick,
  executeChessAbility,
  executeChessMove,
  getPseudoLegalMoves,
  projectStateForPlayer,
  runBotTurn,
  type ServerChessState,
} from './src/server/chessEngine.ts';
import type {
  AbilityId,
  BoardCoord,
  ClientMessage,
  CovenantId,
  LobbyRoomSummary,
  PieceKind,
  PieceSide,
  PlayerInfo,
  ServerMessage,
  VisualCue,
} from './src/shared/gameTypes.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const TURN_DURATION_MS = 45_000;
const DISCONNECT_GRACE_MS = 25_000;

interface InternalRoom {
  state: ServerChessState;
  turnTimer: ReturnType<typeof setTimeout> | null;
  botTimer: ReturnType<typeof setTimeout> | null;
  disconnectTimers: Map<string, ReturnType<typeof setTimeout>>;
}

interface ClientSession {
  playerId: string;
  name: string;
  covenant: CovenantId;
  ws: WebSocket | null;
  roomId: string | null;
}

const sessions = new Map<string, ClientSession>();
const socketToPlayer = new Map<WebSocket, string>();
const rooms = new Map<string, InternalRoom>();
const matchmakingQueue: string[] = [];

function randomId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(4).toString('hex')}`;
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 5; i += 1) {
    code += chars[crypto.randomInt(0, chars.length)];
  }
  return rooms.has(code) ? generateRoomCode() : code;
}

function sanitizeName(raw: unknown, fallback: string, maxLen = 20): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/[\u0000-\u001F\u007F<>]/g, '').trim();
  if (!cleaned) return fallback;
  return cleaned.slice(0, maxLen);
}

function sendToPlayer(playerId: string, payload: ServerMessage): void {
  const session = sessions.get(playerId);
  if (!session || !session.ws || session.ws.readyState !== WebSocket.OPEN) {
    return;
  }
  session.ws.send(JSON.stringify(payload));
}

function getOnlineCount(): number {
  let count = 0;
  for (const s of sessions.values()) {
    if (s.ws && s.ws.readyState === WebSocket.OPEN) count += 1;
  }
  return count;
}

function getOpenRooms(): LobbyRoomSummary[] {
  const list: LobbyRoomSummary[] = [];
  for (const internal of rooms.values()) {
    const r = internal.state;
    if (r.isPrivate || r.isPractice) continue;
    if (r.phase !== 'WAITING') continue;
    if (r.players.length >= 2) continue;
    list.push({
      roomId: r.roomId,
      roomName: r.roomName,
      hostName: r.players[0]?.name ?? 'Anfitrión',
      playerCount: r.players.length,
      maxPlayers: 2,
      phase: r.phase,
    });
  }
  return list;
}

function broadcastLobby(): void {
  const payload: ServerMessage = {
    type: 'lobby:update',
    onlineCount: getOnlineCount(),
    openRooms: getOpenRooms(),
  };
  for (const session of sessions.values()) {
    if (!session.roomId && session.ws && session.ws.readyState === WebSocket.OPEN) {
      session.ws.send(JSON.stringify(payload));
    }
  }
}

function broadcastRoom(internal: InternalRoom, cues?: VisualCue[]): void {
  for (const player of internal.state.players) {
    if (player.isBot) continue;
    const projected = projectStateForPlayer(internal.state, player.id);
    // Filter visual cues to only coordinates visible to this player (unless empty/mist)
    const visibleCues = cues?.filter((cue) => {
      const tile = projected.board[cue.row]?.[cue.col];
      return tile && tile.visibility !== 'hidden';
    });
    sendToPlayer(player.id, {
      type: 'room:state',
      room: projected,
      cues: visibleCues && visibleCues.length > 0 ? visibleCues : undefined,
    });
  }
}

function clearRoomTimers(internal: InternalRoom): void {
  if (internal.turnTimer) {
    clearTimeout(internal.turnTimer);
    internal.turnTimer = null;
  }
  if (internal.botTimer) {
    clearTimeout(internal.botTimer);
    internal.botTimer = null;
  }
  for (const timer of internal.disconnectTimers.values()) {
    clearTimeout(timer);
  }
  internal.disconnectTimers.clear();
}

function removeFromQueue(playerId: string): void {
  const idx = matchmakingQueue.indexOf(playerId);
  if (idx !== -1) {
    matchmakingQueue.splice(idx, 1);
    sendToPlayer(playerId, { type: 'queue:status', inQueue: false });
  }
}

function isValidCovenantId(val: unknown): val is CovenantId {
  return val === 'sunlight' || val === 'darkmoon' || val === 'chaos';
}

function makePlayerInfo(
  id: string,
  name: string,
  side: PieceSide,
  covenant: CovenantId = 'sunlight',
  isBot = false
): PlayerInfo {
  return {
    id,
    name,
    side,
    covenant,
    isBot,
    connected: true,
    souls: covenant === 'sunlight' ? 4 : 3,
    maxSouls: 10,
    captures: 0,
    abilitiesUsed: 0,
    rematchReady: isBot,
  };
}

function createRoomWithPlayers(
  p1: PlayerInfo,
  p2: PlayerInfo | null,
  options: { roomName: string; isPrivate: boolean; isPractice: boolean }
): InternalRoom {
  const roomId = generateRoomCode();
  const players: PlayerInfo[] = p2 ? [p1, p2] : [p1];
  const whiteCov = p1.side === 'white' ? p1.covenant : (p2?.covenant ?? 'sunlight');
  const blackCov = p2?.side === 'black' ? p2.covenant : 'sunlight';
  const state: ServerChessState = {
    roomId,
    roomName: options.roomName,
    isPrivate: options.isPrivate,
    isPractice: options.isPractice,
    phase: p2 ? 'PLAYING' : 'WAITING',
    bossPhase2: false,
    turnNumber: 1,
    currentTurnSide: 'white',
    abilityUsedThisTurn: false,
    players,
    grid: createInitialGrid(whiteCov, blackCov),
    bonfires: [],
    beacons: [],
    capturedByWhite: [],
    capturedByBlack: [],
    lastMoveFrom: null,
    lastMoveTo: null,
    turnDeadline: p2 ? Date.now() + TURN_DURATION_MS : null,
    winnerSide: null,
    winReason: null,
    finishedAt: null,
    logs: [],
  };

  if (p2) {
    appendChessLog(
      state,
      'Crisol',
      'La niebla desciende sobre el tablero. ¡Comienza el duelo de ceniza!',
      'system'
    );
  }

  const internal: InternalRoom = {
    state,
    turnTimer: null,
    botTimer: null,
    disconnectTimers: new Map(),
  };
  rooms.set(roomId, internal);

  if (p2) {
    scheduleTurnOrBot(internal);
  }

  return internal;
}

function scheduleTurnOrBot(internal: InternalRoom): void {
  if (internal.turnTimer) {
    clearTimeout(internal.turnTimer);
    internal.turnTimer = null;
  }
  if (internal.botTimer) {
    clearTimeout(internal.botTimer);
    internal.botTimer = null;
  }

  const { state } = internal;
  if (state.phase !== 'PLAYING') {
    state.turnDeadline = null;
    return;
  }

  const currentPlayer = state.players.find((p) => p.side === state.currentTurnSide);
  if (!currentPlayer) return;

  state.turnDeadline = Date.now() + TURN_DURATION_MS;

  if (currentPlayer.isBot) {
    internal.botTimer = setTimeout(() => {
      if (state.phase !== 'PLAYING' || state.currentTurnSide !== currentPlayer.side) return;
      const cues = runBotTurn(state);
      scheduleTurnOrBot(internal);
      broadcastRoom(internal, cues);
    }, 850);
  } else {
    internal.turnTimer = setTimeout(() => {
      if (state.phase !== 'PLAYING' || state.currentTurnSide !== currentPlayer.side) return;
      // Fallback: pick first legal move on timeout so matches never stall
      let moved = false;
      for (let r = 0; r < 8 && !moved; r += 1) {
        for (let c = 0; c < 8 && !moved; c += 1) {
          const piece = state.grid[r][c];
          if (!piece || piece.side !== currentPlayer.side || piece.stunTurns > 0) continue;
          const moves = getPseudoLegalMoves(state.grid, { row: r, col: c });
          if (moves.length > 0) {
            const res = executeChessMove(state, currentPlayer.side, { row: r, col: c }, moves[0]);
            moved = true;
            scheduleTurnOrBot(internal);
            broadcastRoom(internal, res.cues);
          }
        }
      }
      if (!moved) {
        endTurnAndTick(state);
        scheduleTurnOrBot(internal);
        broadcastRoom(internal);
      }
    }, TURN_DURATION_MS + 250);
  }
}

function leaveRoom(playerId: string, reason = 'El rival ha abandonado el tablero.'): void {
  const session = sessions.get(playerId);
  if (!session || !session.roomId) return;

  const roomId = session.roomId;
  session.roomId = null;
  const internal = rooms.get(roomId);
  if (!internal) return;

  clearRoomTimers(internal);
  rooms.delete(roomId);

  for (const p of internal.state.players) {
    if (p.id !== playerId && !p.isBot) {
      const other = sessions.get(p.id);
      if (other) other.roomId = null;
      sendToPlayer(p.id, { type: 'room:closed', reason });
    }
  }

  broadcastLobby();
}

function isValidCoord(val: unknown): val is BoardCoord {
  if (!val || typeof val !== 'object') return false;
  const c = val as { row?: unknown; col?: unknown };
  return (
    typeof c.row === 'number' &&
    typeof c.col === 'number' &&
    Number.isInteger(c.row) &&
    Number.isInteger(c.col)
  );
}

function isValidAbilityId(val: unknown): val is AbilityId {
  return (
    val === 'hollow_shield' ||
    val === 'iron_bastion' ||
    val === 'spectral_leap' ||
    val === 'guiding_light' ||
    val === 'mist_veil' ||
    val === 'chaos_flame' ||
    val === 'kindle_bonfire'
  );
}

function handleMessage(session: ClientSession, rawData: string): void {
  let msg: ClientMessage;
  try {
    msg = JSON.parse(rawData) as ClientMessage;
  } catch {
    sendToPlayer(session.playerId, { type: 'error:notice', message: 'Mensaje no válido.' });
    return;
  }

  if (!msg || typeof msg.type !== 'string') return;

  switch (msg.type) {
    case 'auth:hello': {
      session.name = sanitizeName(msg.name, session.name || 'Latente');
      if (session.roomId) {
        const internal = rooms.get(session.roomId);
        if (internal) {
          const player = internal.state.players.find((p) => p.id === session.playerId);
          if (player) {
            player.name = session.name;
            player.connected = true;
            const timer = internal.disconnectTimers.get(session.playerId);
            if (timer) {
              clearTimeout(timer);
              internal.disconnectTimers.delete(session.playerId);
            }
          }
          sendToPlayer(session.playerId, {
            type: 'session:ready',
            playerId: session.playerId,
            playerName: session.name,
            onlineCount: getOnlineCount(),
            inQueue: matchmakingQueue.includes(session.playerId),
            openRooms: getOpenRooms(),
            room: projectStateForPlayer(internal.state, session.playerId),
          });
          broadcastRoom(internal);
          return;
        }
        session.roomId = null;
      }

      sendToPlayer(session.playerId, {
        type: 'session:ready',
        playerId: session.playerId,
        playerName: session.name,
        onlineCount: getOnlineCount(),
        inQueue: matchmakingQueue.includes(session.playerId),
        openRooms: getOpenRooms(),
        room: null,
      });
      broadcastLobby();
      break;
    }

    case 'queue:join': {
      if (session.roomId) return;
      if (isValidCovenantId(msg.covenant)) session.covenant = msg.covenant;
      if (!matchmakingQueue.includes(session.playerId)) {
        matchmakingQueue.push(session.playerId);
      }
      sendToPlayer(session.playerId, { type: 'queue:status', inQueue: true });

      while (matchmakingQueue.length >= 2) {
        const id1 = matchmakingQueue.shift()!;
        const id2 = matchmakingQueue.shift()!;
        const s1 = sessions.get(id1);
        const s2 = sessions.get(id2);
        if (!s1 || !s1.ws || s1.ws.readyState !== WebSocket.OPEN || s1.roomId) {
          if (s2 && s2.ws && s2.ws.readyState === WebSocket.OPEN && !s2.roomId) {
            matchmakingQueue.unshift(id2);
          }
          continue;
        }
        if (!s2 || !s2.ws || s2.ws.readyState !== WebSocket.OPEN || s2.roomId) {
          matchmakingQueue.unshift(id1);
          continue;
        }

        const p1 = makePlayerInfo(s1.playerId, s1.name, 'white', s1.covenant);
        const p2 = makePlayerInfo(s2.playerId, s2.name, 'black', s2.covenant);
        const internal = createRoomWithPlayers(p1, p2, {
          roomName: `Duelo: ${s1.name} vs ${s2.name}`,
          isPrivate: true,
          isPractice: false,
        });
        s1.roomId = internal.state.roomId;
        s2.roomId = internal.state.roomId;
        sendToPlayer(s1.playerId, { type: 'queue:status', inQueue: false });
        sendToPlayer(s2.playerId, { type: 'queue:status', inQueue: false });
        broadcastRoom(internal);
        broadcastLobby();
      }
      break;
    }

    case 'queue:leave': {
      removeFromQueue(session.playerId);
      break;
    }

    case 'room:create': {
      if (session.roomId) return;
      removeFromQueue(session.playerId);
      if (isValidCovenantId(msg.covenant)) session.covenant = msg.covenant;
      const roomName = sanitizeName(msg.roomName, `Catedral de ${session.name}`, 30);
      const isPrivate = Boolean(msg.isPrivate);
      const p1 = makePlayerInfo(session.playerId, session.name, 'white', session.covenant);
      const internal = createRoomWithPlayers(p1, null, {
        roomName,
        isPrivate,
        isPractice: false,
      });
      session.roomId = internal.state.roomId;
      broadcastRoom(internal);
      broadcastLobby();
      break;
    }

    case 'room:create_practice': {
      if (session.roomId) return;
      removeFromQueue(session.playerId);
      if (isValidCovenantId(msg.covenant)) session.covenant = msg.covenant;
      const p1 = makePlayerInfo(session.playerId, session.name, 'white', session.covenant);
      const bot = makePlayerInfo(
        randomId('bot'),
        'Señor de la Ceniza (IA)',
        'black',
        'darkmoon',
        true
      );
      const internal = createRoomWithPlayers(p1, bot, {
        roomName: 'Práctica contra Señor de la Ceniza (IA)',
        isPrivate: true,
        isPractice: true,
      });
      session.roomId = internal.state.roomId;
      broadcastRoom(internal);
      broadcastLobby();
      break;
    }

    case 'room:join': {
      if (session.roomId) return;
      if (isValidCovenantId(msg.covenant)) session.covenant = msg.covenant;
      const code = sanitizeName(msg.roomId, '', 10).toUpperCase();
      const internal = rooms.get(code);
      if (!internal) {
        sendToPlayer(session.playerId, {
          type: 'error:notice',
          message: `No existe ninguna sala con el código "${code}".`,
        });
        return;
      }
      if (internal.state.phase !== 'WAITING' || internal.state.players.length >= 2) {
        sendToPlayer(session.playerId, {
          type: 'error:notice',
          message: 'La sala ya está completa o la partida ha comenzado.',
        });
        return;
      }

      removeFromQueue(session.playerId);
      const p2 = makePlayerInfo(session.playerId, session.name, 'black', session.covenant);
      internal.state.players.push(p2);
      const p1 = internal.state.players[0];
      internal.state.grid = createInitialGrid(p1?.covenant ?? 'sunlight', p2.covenant);
      internal.state.phase = 'PLAYING';
      session.roomId = internal.state.roomId;
      appendChessLog(
        internal.state,
        'Crisol',
        'La niebla desciende sobre el tablero. ¡Comienza el duelo de ceniza!',
        'system'
      );
      scheduleTurnOrBot(internal);
      broadcastRoom(internal);
      broadcastLobby();
      break;
    }

    case 'room:leave': {
      leaveRoom(session.playerId);
      break;
    }

    case 'chess:move': {
      if (!session.roomId) return;
      const internal = rooms.get(session.roomId);
      if (!internal) return;
      const player = internal.state.players.find((p) => p.id === session.playerId);
      if (!player) return;

      if (!isValidCoord(msg.from) || !isValidCoord(msg.to)) {
        sendToPlayer(session.playerId, { type: 'error:notice', message: 'Coordenadas inválidas.' });
        return;
      }
      const stunTarget = isValidCoord(msg.spectralStunTarget)
        ? msg.spectralStunTarget
        : undefined;
      const promotion: PieceKind | undefined =
        msg.promotion === 'queen' ||
        msg.promotion === 'rook' ||
        msg.promotion === 'knight' ||
        msg.promotion === 'bishop'
          ? msg.promotion
          : undefined;

      const res = executeChessMove(
        internal.state,
        player.side,
        msg.from,
        msg.to,
        stunTarget,
        promotion
      );
      if (!res.ok) {
        if (res.error) sendToPlayer(session.playerId, { type: 'error:notice', message: res.error });
        return;
      }

      scheduleTurnOrBot(internal);
      broadcastRoom(internal, res.cues);
      break;
    }

    case 'chess:ability': {
      if (!session.roomId) return;
      const internal = rooms.get(session.roomId);
      if (!internal) return;
      const player = internal.state.players.find((p) => p.id === session.playerId);
      if (!player) return;

      if (typeof msg.pieceId !== 'string' || !isValidAbilityId(msg.abilityId)) {
        sendToPlayer(session.playerId, { type: 'error:notice', message: 'Habilidad no válida.' });
        return;
      }

      const coord = isValidCoord(msg.targetCoord) ? msg.targetCoord : undefined;
      const targetPieceId = typeof msg.targetPieceId === 'string' ? msg.targetPieceId : undefined;
      const res = executeChessAbility(
        internal.state,
        player.side,
        msg.pieceId,
        msg.abilityId,
        coord,
        targetPieceId
      );
      if (!res.ok) {
        if (res.error) sendToPlayer(session.playerId, { type: 'error:notice', message: res.error });
        return;
      }

      scheduleTurnOrBot(internal);
      broadcastRoom(internal, res.cues);
      break;
    }

    case 'room:rematch': {
      if (!session.roomId) return;
      const internal = rooms.get(session.roomId);
      if (!internal || internal.state.phase !== 'FINISHED') return;
      const player = internal.state.players.find((p) => p.id === session.playerId);
      if (!player) return;
      player.rematchReady = true;

      if (internal.state.players.every((p) => p.rematchReady)) {
        const wPlayer = internal.state.players.find((p) => p.side === 'white');
        const bPlayer = internal.state.players.find((p) => p.side === 'black');
        internal.state.phase = 'PLAYING';
        internal.state.bossPhase2 = false;
        internal.state.turnNumber = 1;
        internal.state.currentTurnSide = 'white';
        internal.state.abilityUsedThisTurn = false;
        internal.state.grid = createInitialGrid(
          wPlayer?.covenant ?? 'sunlight',
          bPlayer?.covenant ?? 'sunlight'
        );
        internal.state.bonfires = [];
        internal.state.beacons = [];
        internal.state.capturedByWhite = [];
        internal.state.capturedByBlack = [];
        internal.state.lastMoveFrom = null;
        internal.state.lastMoveTo = null;
        internal.state.winnerSide = null;
        internal.state.winReason = null;
        internal.state.finishedAt = null;
        internal.state.logs = [];
        for (const p of internal.state.players) {
          p.souls = p.covenant === 'sunlight' ? 4 : 3;
          p.captures = 0;
          p.abilitiesUsed = 0;
          p.rematchReady = p.isBot;
        }
        appendChessLog(
          internal.state,
          'Crisol',
          '¡Revancha iniciada! La niebla cubre el tablero.',
          'system'
        );
        scheduleTurnOrBot(internal);
      }

      broadcastRoom(internal);
      break;
    }
  }
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, online: getOnlineCount(), rooms: rooms.size });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const tempId = randomId('plr');
    const session: ClientSession = {
      playerId: tempId,
      name: `Latente ${tempId.slice(-3).toUpperCase()}`,
      covenant: 'sunlight',
      ws,
      roomId: null,
    };
    sessions.set(tempId, session);
    socketToPlayer.set(ws, tempId);

    ws.on('message', (raw) => {
      const activeId = socketToPlayer.get(ws);
      const activeSession = activeId ? sessions.get(activeId) : undefined;
      if (!activeSession) return;

      try {
        const parsed = JSON.parse(raw.toString()) as ClientMessage;
        if (
          parsed.type === 'auth:hello' &&
          typeof parsed.playerId === 'string' &&
          parsed.playerId !== activeSession.playerId &&
          sessions.has(parsed.playerId)
        ) {
          const existing = sessions.get(parsed.playerId)!;
          if (!existing.ws || existing.ws.readyState !== WebSocket.OPEN) {
            sessions.delete(activeSession.playerId);
            existing.ws = ws;
            socketToPlayer.set(ws, existing.playerId);
            handleMessage(existing, raw.toString());
            return;
          }
        }
      } catch {
        // Handled in handleMessage
      }

      handleMessage(activeSession, raw.toString());
    });

    ws.on('close', () => {
      const currentId = socketToPlayer.get(ws);
      socketToPlayer.delete(ws);
      if (!currentId) return;

      const s = sessions.get(currentId);
      if (!s) return;
      s.ws = null;
      removeFromQueue(currentId);

      if (s.roomId) {
        const internal = rooms.get(s.roomId);
        if (internal) {
          const p = internal.state.players.find((pl) => pl.id === currentId);
          if (p) {
            p.connected = false;
            broadcastRoom(internal);
          }
          const timer = setTimeout(() => {
            if (!s.ws || s.ws.readyState !== WebSocket.OPEN) {
              leaveRoom(currentId, 'El rival se desconectó del duelo.');
              sessions.delete(currentId);
            }
          }, DISCONNECT_GRACE_MS);
          internal.disconnectTimers.set(currentId, timer);
        }
      } else {
        sessions.delete(currentId);
      }

      broadcastLobby();
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await import('vite');
    const viteServer = await vite.createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(viteServer.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Crónicas del Crisol (Ajedrez de Ceniza) running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
