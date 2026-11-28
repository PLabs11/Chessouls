import { useCallback, useEffect, useRef, useState } from 'react';
import { ChessArena } from './components/ChessArena';
import { LobbyView } from './components/LobbyView';
import { TopBar } from './components/TopBar';
import { WaitingView } from './components/WaitingView';
import type {
  AbilityId,
  BoardCoord,
  ClientMessage,
  ClientRoomState,
  CovenantId,
  LobbyRoomSummary,
  MatchHistoryEntry,
  PieceKind,
  ServerMessage,
  VisualCue,
} from './shared/gameTypes';
import {
  loadAshFeats,
  recordMatchForFeats,
  resetAshFeats,
  saveAshFeats,
  type AshFeatsProgress,
} from './utils/achievements';
import { soundFX } from './utils/sound';

const HISTORY_STORAGE_KEY = 'cronicas_match_history_v1';

function loadMatchHistory(): MatchHistoryEntry[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is MatchHistoryEntry =>
          Boolean(item) &&
          typeof item.id === 'string' &&
          typeof item.roomId === 'string' &&
          typeof item.opponentName === 'string' &&
          (item.result === 'Victoria' || item.result === 'Derrota') &&
          typeof item.turns === 'number' &&
          typeof item.isPractice === 'boolean' &&
          typeof item.finishedAt === 'string'
      )
      .slice(0, 5);
  } catch {
    return [];
  }
}

export default function App() {
  const [connected, setConnected] = useState(false);
  const [playerName, setPlayerName] = useState<string>('Latente');
  const [onlineCount, setOnlineCount] = useState<number>(1);
  const [inQueue, setInQueue] = useState<boolean>(false);
  const [openRooms, setOpenRooms] = useState<LobbyRoomSummary[]>([]);
  const [room, setRoom] = useState<ClientRoomState | null>(null);
  const [activeCues, setActiveCues] = useState<VisualCue[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [muted, setMuted] = useState<boolean>(false);
  const [covenant, setCovenant] = useState<CovenantId>('sunlight');
  const [matchHistory, setMatchHistory] = useState<MatchHistoryEntry[]>(() => loadMatchHistory());
  const [ashFeats, setAshFeats] = useState<AshFeatsProgress>(() => loadAshFeats());

  const wsRef = useRef<WebSocket | null>(null);
  const playerIdRef = useRef<string>('');
  const playerNameRef = useRef<string>('Latente');
  const prevRoomRef = useRef<{ roomId: string; phase: ClientRoomState['phase'] } | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showNotice = useCallback((msg: string) => {
    setNotice(msg);
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = setTimeout(() => setNotice(null), 4000);
  }, []);

  const sendMessage = useCallback((payload: ClientMessage) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }, []);

  useEffect(() => {
    let unmounted = false;

    const connect = () => {
      if (unmounted) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        if (unmounted) return;
        setConnected(true);
        ws.send(
          JSON.stringify({
            type: 'auth:hello',
            playerId: playerIdRef.current || undefined,
            name: playerNameRef.current || 'Latente',
          })
        );
      };

      ws.onmessage = (event) => {
        let data: ServerMessage;
        try {
          data = JSON.parse(event.data as string) as ServerMessage;
        } catch {
          return;
        }

        switch (data.type) {
          case 'session:ready': {
            playerIdRef.current = data.playerId;
            setOnlineCount(data.onlineCount);
            setInQueue(data.inQueue);
            setOpenRooms(data.openRooms);
            prevRoomRef.current = data.room
              ? { roomId: data.room.roomId, phase: data.room.phase }
              : null;
            setRoom(data.room);
            break;
          }
          case 'lobby:update': {
            setOnlineCount(data.onlineCount);
            setOpenRooms(data.openRooms);
            break;
          }
          case 'queue:status': {
            setInQueue(data.inQueue);
            break;
          }
          case 'room:state': {
            const wasFinished =
              prevRoomRef.current?.roomId === data.room.roomId &&
              prevRoomRef.current?.phase === 'FINISHED';
            prevRoomRef.current = { roomId: data.room.roomId, phase: data.room.phase };

            if (!wasFinished && data.room.phase === 'FINISHED') {
              const didWin = data.room.winnerSide === data.room.mySide;
              if (didWin) {
                soundFX.playVictory();
              } else {
                soundFX.playDefeat();
              }

              const opponent = data.room.players.find((p) => p.side !== data.room.mySide);
              const finishedAt = data.room.finishedAt ?? new Date().toISOString();
              const entryId = `${data.room.roomId}_${finishedAt}`;
              const entry: MatchHistoryEntry = {
                id: entryId,
                roomId: data.room.roomId,
                opponentName: opponent?.name ?? 'Rival',
                result: didWin ? 'Victoria' : 'Derrota',
                turns: data.room.turnNumber,
                isPractice: data.room.isPractice,
                finishedAt,
              };

              setMatchHistory((curr) => {
                if (curr.some((item) => item.id === entryId)) return curr;
                const next = [entry, ...curr].slice(0, 5);
                try {
                  window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
                } catch {
                  // Ignore storage quota errors
                }
                return next;
              });

              const finishedRoomSnapshot: ClientRoomState = {
                ...data.room,
                finishedAt,
              };
              setAshFeats((curr) => {
                const { nextProgress, newlyUnlocked } = recordMatchForFeats(
                  curr,
                  finishedRoomSnapshot
                );
                if (nextProgress !== curr) {
                  saveAshFeats(nextProgress);
                }
                if (newlyUnlocked.length > 0) {
                  const titles = newlyUnlocked.map((f) => f.title).join(', ');
                  showNotice(`Hazaña de Ceniza desbloqueada: ${titles}`);
                }
                return nextProgress;
              });
            }

            setRoom(data.room);

            if (data.cues && data.cues.length > 0) {
              setActiveCues(data.cues);
              const first = data.cues[0];
              if (first.tone === 'shield') soundFX.playShield();
              else if (first.tone === 'damage') soundFX.playHit(true);
              else if (first.tone === 'ability' || first.tone === 'mist') soundFX.playHeal();

              setTimeout(() => {
                setActiveCues((curr) =>
                  curr.filter((item) => !data.cues!.some((c) => c.id === item.id))
                );
              }, 1200);
            } else if (data.room.phase === 'PLAYING') {
              soundFX.playClick();
            }
            break;
          }
          case 'room:closed': {
            prevRoomRef.current = null;
            setRoom(null);
            setInQueue(false);
            showNotice(data.reason);
            break;
          }
          case 'error:notice': {
            showNotice(data.message);
            break;
          }
        }
      };

      ws.onclose = () => {
        if (unmounted) return;
        setConnected(false);
        reconnectTimerRef.current = setTimeout(connect, 1600);
      };
    };

    connect();

    return () => {
      unmounted = true;
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
      wsRef.current?.close();
    };
  }, [showNotice]);

  const handlePlayerNameChange = (nextName: string) => {
    setPlayerName(nextName);
    playerNameRef.current = nextName;
    if (connected) {
      sendMessage({
        type: 'auth:hello',
        playerId: playerIdRef.current || undefined,
        name: nextName || 'Latente',
      });
    }
  };

  const handleToggleMute = () => {
    const next = !muted;
    soundFX.muted = next;
    setMuted(next);
    if (!next) soundFX.playClick();
  };

  const handleToggleQueue = () => {
    soundFX.playClick();
    sendMessage({ type: inQueue ? 'queue:leave' : 'queue:join', covenant });
  };

  const handleCreateRoom = (roomName: string, isPrivate: boolean) => {
    soundFX.playClick();
    sendMessage({ type: 'room:create', roomName, isPrivate, covenant });
  };

  const handleJoinRoom = (roomId: string) => {
    soundFX.playClick();
    sendMessage({ type: 'room:join', roomId, covenant });
  };

  const handleCreatePractice = () => {
    soundFX.playClick();
    sendMessage({ type: 'room:create_practice', covenant });
  };

  const handleLeaveRoom = () => {
    soundFX.playClick();
    sendMessage({ type: 'room:leave' });
    prevRoomRef.current = null;
    setRoom(null);
  };

  const handleResetFeats = () => {
    soundFX.playClick();
    setAshFeats(resetAshFeats());
    showNotice('Progreso de Hazañas de Ceniza reiniciado.');
  };

  const handleMove = (
    from: BoardCoord,
    to: BoardCoord,
    spectralStunTarget?: BoardCoord,
    promotion?: PieceKind
  ) => {
    sendMessage({ type: 'chess:move', from, to, spectralStunTarget, promotion });
  };

  const handleCastAbility = (
    pieceId: string,
    abilityId: AbilityId,
    targetCoord?: BoardCoord,
    targetPieceId?: string
  ) => {
    sendMessage({ type: 'chess:ability', pieceId, abilityId, targetCoord, targetPieceId });
  };

  const handleRematch = () => {
    soundFX.playClick();
    sendMessage({ type: 'room:rematch' });
  };

  const handleNavigateSection = (sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0C10] text-[#ECEAE4] flex flex-col">
      <TopBar
        inRoom={Boolean(room)}
        roomPhase={room?.phase ?? null}
        muted={muted}
        onToggleMute={handleToggleMute}
        onLeaveRoom={handleLeaveRoom}
        onNavigateSection={handleNavigateSection}
      />

      {notice && (
        <div className="max-w-[1320px] mx-auto w-full px-6 pt-4">
          <div className="rounded-lg border border-amber-500/50 bg-amber-950/40 px-4 py-2.5 text-sm text-amber-200 flex items-center justify-between gap-4">
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="text-xs font-semibold text-amber-300 hover:text-white cursor-pointer"
            >
              Cerrar
            </button>
          </div>
        </div>
      )}

      <div className="flex-1">
        {!room ? (
          <LobbyView
            connected={connected}
            playerName={playerName}
            onPlayerNameChange={handlePlayerNameChange}
            covenant={covenant}
            onCovenantChange={setCovenant}
            onlineCount={onlineCount}
            inQueue={inQueue}
            openRooms={openRooms}
            matchHistory={matchHistory}
            ashFeats={ashFeats}
            onResetFeats={handleResetFeats}
            onToggleQueue={handleToggleQueue}
            onCreateRoom={handleCreateRoom}
            onJoinRoom={handleJoinRoom}
            onCreatePractice={handleCreatePractice}
          />
        ) : room.phase === 'WAITING' ? (
          <WaitingView room={room} onLeaveRoom={handleLeaveRoom} />
        ) : (
          <ChessArena
            room={room}
            activeCues={activeCues}
            onMove={handleMove}
            onCastAbility={handleCastAbility}
            onRematch={handleRematch}
            onLeaveRoom={handleLeaveRoom}
          />
        )}
      </div>
    </div>
  );
}
