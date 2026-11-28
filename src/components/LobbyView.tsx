import { useState } from 'react';
import {
  Swords,
  Users,
  KeyRound,
  Bot,
  ArrowRight,
  Flame,
  EyeOff,
  Trophy,
  Skull,
  History,
  Award,
  CheckCircle2,
  RotateCcw,
} from 'lucide-react';
import { ARENA_BACKDROP_SRC } from '../client/heroAssets';
import {
  ABILITY_CATALOG,
  COVENANT_LIST,
  PIECE_LORE_LIST,
  type CovenantId,
  type LobbyRoomSummary,
  type MatchHistoryEntry,
  type PieceKind,
} from '../shared/gameTypes';
import {
  ASH_FEATS_LIST,
  getFeatStatus,
  type AshFeatsProgress,
} from '../utils/achievements';
import { ChessPiecePortrait } from './ChessPieceIcon';

interface LobbyViewProps {
  connected: boolean;
  playerName: string;
  onPlayerNameChange: (name: string) => void;
  covenant: CovenantId;
  onCovenantChange: (covenant: CovenantId) => void;
  onlineCount: number;
  inQueue: boolean;
  openRooms: LobbyRoomSummary[];
  matchHistory: MatchHistoryEntry[];
  ashFeats: AshFeatsProgress;
  onResetFeats: () => void;
  onToggleQueue: () => void;
  onCreateRoom: (roomName: string, isPrivate: boolean) => void;
  onJoinRoom: (roomId: string) => void;
  onCreatePractice: () => void;
}

export function LobbyView({
  connected,
  playerName,
  onPlayerNameChange,
  covenant,
  onCovenantChange,
  onlineCount,
  inQueue,
  openRooms,
  matchHistory,
  ashFeats,
  onResetFeats,
  onToggleQueue,
  onCreateRoom,
  onJoinRoom,
  onCreatePractice,
}: LobbyViewProps) {
  const formatFinishedDate = (iso: string) => {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return 'Fecha desconocida';
    return new Intl.DateTimeFormat('es-ES', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  };
  const [joinCode, setJoinCode] = useState('');
  const [customRoomName, setCustomRoomName] = useState('');
  const [privateRoom, setPrivateRoom] = useState(false);
  const [showCreatePanel, setShowCreatePanel] = useState(false);
  const [selectedKind, setSelectedKind] = useState<PieceKind>('knight');
  const [confirmResetFeats, setConfirmResetFeats] = useState(false);

  const featEntries = ASH_FEATS_LIST.map((feat) => ({
    feat,
    status: getFeatStatus(feat, ashFeats),
  }));
  const unlockedFeatsCount = featEntries.filter((entry) => entry.status.unlocked).length;
  const hasAnyFeatProgress =
    ashFeats.totalWins > 0 ||
    ashFeats.totalCaptures > 0 ||
    ashFeats.totalAbilitiesUsed > 0 ||
    unlockedFeatsCount > 0;

  const inspectedPiece =
    PIECE_LORE_LIST.find((p) => p.kind === selectedKind) ?? PIECE_LORE_LIST[0];
  const inspectedAbility = ABILITY_CATALOG[inspectedPiece.abilityId];
  const bishopSecondary = ABILITY_CATALOG.mist_veil;

  const handleJoinByCode = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = joinCode.trim().toUpperCase();
    if (cleaned) {
      onJoinRoom(cleaned);
    }
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onCreateRoom(customRoomName.trim() || `Catedral de ${playerName || 'Latente'}`, privateRoom);
  };

  return (
    <main className="max-w-[1320px] mx-auto px-6 py-8 space-y-12">
      {/* Hero Arena Stage */}
      <section
        id="inicio"
        className="relative rounded-xl overflow-hidden border border-stone-800 bg-[#13161E]"
      >
        <img
          src={ARENA_BACKDROP_SRC}
          alt="Catedral en ruinas del Crisol al anochecer"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-45"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0B0C10]/96 via-[#0B0C10]/84 to-[#0B0C10]/45" />

        <div className="relative z-10 p-8 md:p-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="flex flex-wrap items-center gap-2 text-xs text-stone-300">
              <span>Ajedrez Táctico · Niebla de Guerra · Habilidades de Ceniza</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">
                {connected ? `${onlineCount} en línea` : 'Conectando...'}
              </span>
            </div>

            <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold text-stone-50 leading-tight text-balance">
              Ajedrez en la Niebla del Abismo
            </h1>

            <p className="text-base text-stone-300 max-w-2xl leading-relaxed">
              Comanda tu hueste en un tablero 8×8 envuelto en neblina. Los ejércitos enemigos se
              ocultan tras brumas oscuras y tanto tus piezas como las del rival despliegan
              habilidades alimentadas por Almas.
            </p>

            <div className="max-w-md space-y-2">
              <label
                htmlFor="player-name-input"
                className="block text-xs font-semibold text-stone-300"
              >
                Nombre de Latente
              </label>
              <input
                id="player-name-input"
                type="text"
                maxLength={20}
                value={playerName}
                onChange={(e) => onPlayerNameChange(e.target.value)}
                placeholder="Tu nombre en el tablero"
                className="w-full px-4 py-2.5 rounded-lg bg-[#0B0C10]/90 border border-stone-700 text-stone-100 placeholder:text-stone-500 focus:outline-none focus:ring-2 focus:ring-amber-500/70 text-sm"
              />
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold text-stone-300">Juramento de Combate</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {COVENANT_LIST.map((cov) => {
                  const selected = covenant === cov.id;
                  return (
                    <button
                      key={cov.id}
                      type="button"
                      onClick={() => onCovenantChange(cov.id)}
                      className={`text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                        selected
                          ? 'bg-amber-600/20 border-amber-500/80 text-stone-100'
                          : 'bg-[#0B0C10]/80 border-stone-800 hover:border-stone-600 text-stone-300'
                      }`}
                    >
                      <div className="text-xs font-semibold truncate">{cov.name}</div>
                      <div className="text-[11px] text-amber-300/90 mt-0.5 truncate">
                        {cov.shortBonus}
                      </div>
                    </button>
                  );
                })}
              </div>
              <p className="text-xs text-stone-400">
                {COVENANT_LIST.find((c) => c.id === covenant)?.description}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                disabled={!connected}
                onClick={onToggleQueue}
                className={`inline-flex items-center gap-2.5 px-6 py-3 rounded-lg text-sm font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
                  inQueue
                    ? 'bg-rose-700 hover:bg-rose-600 text-white'
                    : 'bg-amber-600 hover:bg-amber-500 text-stone-950'
                }`}
              >
                <Swords className="w-4 h-4" />
                {inQueue ? 'Cancelar Invocación' : 'Buscar Duelo Online'}
              </button>

              <button
                type="button"
                disabled={!connected}
                onClick={() => setShowCreatePanel((v) => !v)}
                className="inline-flex items-center gap-2 px-4 py-3 rounded-lg text-sm font-semibold bg-stone-900/90 hover:bg-stone-800 text-stone-100 border border-stone-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                <Users className="w-4 h-4" />
                Crear Sala
              </button>

              <button
                type="button"
                disabled={!connected}
                onClick={onCreatePractice}
                className="inline-flex items-center gap-2 px-4 py-3 rounded-lg text-sm font-semibold bg-stone-900/90 hover:bg-stone-800 text-stone-200 border border-stone-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                <Bot className="w-4 h-4" />
                Práctica vs Señor de la Ceniza (IA)
              </button>
            </div>

            {inQueue && (
              <p className="text-sm text-amber-300 font-medium">
                Esperando a otro jugador conectado para cruzar la niebla...
              </p>
            )}

            {showCreatePanel && (
              <form
                onSubmit={handleCreateSubmit}
                className="p-4 rounded-lg bg-[#0B0C10]/90 border border-stone-800 space-y-3 max-w-lg"
              >
                <div className="flex flex-col sm:flex-row gap-3">
                  <input
                    type="text"
                    maxLength={30}
                    value={customRoomName}
                    onChange={(e) => setCustomRoomName(e.target.value)}
                    placeholder="Nombre de la sala (opcional)"
                    className="flex-1 px-3 py-2 rounded-lg bg-stone-900 border border-stone-700 text-sm text-stone-100 placeholder:text-stone-500 focus:outline-none focus:ring-2 focus:ring-amber-500/60"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-stone-950 text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Abrir Sala
                  </button>
                </div>
                <label className="inline-flex items-center gap-2 text-xs text-stone-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={privateRoom}
                    onChange={(e) => setPrivateRoom(e.target.checked)}
                    className="rounded border-stone-600 bg-stone-900 text-amber-500 focus:ring-amber-500"
                  />
                  Sala privada (solo mediante código)
                </label>
              </form>
            )}
          </div>

          <div className="lg:col-span-5 bg-[#0B0C10]/88 border border-stone-800 rounded-xl p-6 space-y-5">
            <div>
              <h2 className="font-display text-lg font-bold text-stone-100">
                Unirse con Señal de Invocación
              </h2>
              <p className="text-sm text-stone-400 mt-1">
                Introduce el código de 5 caracteres compartido por otro jugador para iniciar el
                ajedrez táctico.
              </p>
            </div>

            <form onSubmit={handleJoinByCode} className="flex gap-2">
              <div className="relative flex-1">
                <KeyRound className="w-4 h-4 text-stone-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  maxLength={8}
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="Ej. A7K2M"
                  className="w-full pl-9 pr-3 py-2.5 rounded-lg bg-stone-900 border border-stone-700 text-sm font-mono-num uppercase tracking-wider text-stone-100 placeholder:text-stone-500 focus:outline-none focus:ring-2 focus:ring-amber-500/60"
                />
              </div>
              <button
                type="submit"
                disabled={!connected || !joinCode.trim()}
                className="px-4 py-2.5 rounded-lg bg-stone-100 hover:bg-white text-stone-950 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40"
              >
                Entrar
              </button>
            </form>

            <div className="pt-3 border-t border-stone-800/80 flex items-center justify-between text-xs text-stone-400">
              <span>Niebla autoritativa en servidor</span>
              <span className="font-mono-num text-stone-300">
                {connected ? 'Conectado' : 'Sin conexión'}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Main Content + Match History Side Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-8 space-y-12">
          {/* Open Rooms */}
          <section id="salas" className="space-y-4">
            <div className="flex items-baseline justify-between gap-4 border-b border-stone-800 pb-3">
              <h2 className="font-display text-2xl font-bold text-stone-100">
                Salas Públicas Abiertas
              </h2>
              <span className="text-xs text-stone-400 font-mono-num">
                {openRooms.length} disponibles
              </span>
            </div>

            {openRooms.length === 0 ? (
              <div className="rounded-xl border border-stone-800 bg-[#13161E] p-8 text-center space-y-2">
                <p className="text-sm font-medium text-stone-300">
                  No hay salas públicas esperando rival en este momento.
                </p>
                <p className="text-xs text-stone-500">
                  Usa «Buscar Duelo Online», crea una sala nueva o entrena contra el Señor de la Ceniza (IA).
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {openRooms.map((room) => (
              <div
                key={room.roomId}
                className="rounded-xl border border-stone-800 bg-[#13161E] p-5 flex items-center justify-between gap-4"
              >
                <div className="min-w-0 space-y-1">
                  <h3 className="text-sm font-semibold text-stone-100 truncate">{room.roomName}</h3>
                  <p className="text-xs text-stone-400 truncate">
                    Anfitrión: {room.hostName} · Código:{' '}
                    <span className="font-mono-num text-stone-200">{room.roomId}</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onJoinRoom(room.roomId)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-stone-950 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Unirse
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Piece & Ability Codex */}
      <section id="codice" className="space-y-6">
        <div className="border-b border-stone-800 pb-3 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
          <h2 className="font-display text-2xl font-bold text-stone-100">
            Piezas y Habilidades de Ceniza
          </h2>
          <p className="text-sm text-stone-400">
            Gana +1 Alma por turno y +2 Almas al capturar para desatar poderes oscuros.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 gap-3">
            {PIECE_LORE_LIST.map((item) => {
              const active = item.kind === inspectedPiece.kind;
              return (
                <button
                  key={item.kind}
                  type="button"
                  onClick={() => setSelectedKind(item.kind)}
                  className={`text-left p-4 rounded-xl border transition-colors flex items-center gap-3 cursor-pointer ${
                    active
                      ? 'bg-[#191E29] border-amber-500/70'
                      : 'bg-[#13161E] border-stone-800 hover:border-stone-700'
                  }`}
                >
                  <ChessPiecePortrait kind={item.kind} side="white" className="w-11 h-11" />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-stone-100 truncate">
                      {item.titleWhite}
                    </div>
                    <div className="text-xs text-stone-400 truncate">{item.role}</div>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-7 rounded-xl border border-stone-800 bg-[#13161E] p-6 space-y-5">
            <div className="flex items-center gap-5 pb-4 border-b border-stone-800/80">
              <div className="flex items-center gap-2.5 shrink-0">
                <ChessPiecePortrait
                  kind={inspectedPiece.kind}
                  side="white"
                  className="w-16 h-16"
                  showCornerGlyph
                />
                <ChessPiecePortrait
                  kind={inspectedPiece.kind}
                  side="black"
                  className="w-16 h-16"
                  showCornerGlyph
                />
              </div>
              <div className="space-y-1">
                <h3 className="font-display text-xl font-bold text-stone-100">
                  {inspectedPiece.titleWhite} / {inspectedPiece.titleBlack}
                </h3>
                <p className="text-xs text-amber-400 font-medium">{inspectedPiece.role}</p>
              </div>
            </div>

            <div className="space-y-3">
              <div className="p-4 rounded-lg bg-[#0B0C10]/80 border border-stone-800 space-y-1.5">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-sm font-semibold text-stone-100">
                    {inspectedAbility.name}
                  </span>
                  <span className="text-xs font-mono-num text-amber-300">
                    {inspectedAbility.shortTag}
                  </span>
                </div>
                <p className="text-xs text-stone-400 leading-relaxed">
                  {inspectedAbility.description}
                </p>
              </div>

              {inspectedPiece.kind === 'bishop' && (
                <div className="p-4 rounded-lg bg-[#0B0C10]/80 border border-stone-800 space-y-1.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-semibold text-stone-100">
                      {bishopSecondary.name}
                    </span>
                    <span className="text-xs font-mono-num text-amber-300">
                      {bishopSecondary.shortTag}
                    </span>
                  </div>
                  <p className="text-xs text-stone-400 leading-relaxed">
                    {bishopSecondary.description}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Rules Section */}
      <section id="reglas" className="space-y-4 pb-8">
        <h2 className="font-display text-2xl font-bold text-stone-100 border-b border-stone-800 pb-3">
          Niebla de Guerra y Reglas del Duelo
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="rounded-xl border border-stone-800 bg-[#13161E] p-5 space-y-2">
            <div className="flex items-center gap-2">
              <EyeOff className="w-4 h-4 text-stone-300" />
              <h3 className="text-base font-semibold text-stone-100">01. Visión, Bruma y Niebla</h3>
            </div>
            <p className="text-sm text-stone-400 leading-relaxed">
              Solo ves las casillas que tus piezas amenazan o rodean al Rey. El borde exterior entra
              en Bruma (ves siluetas enemigas ocultas en neblina) y el fondo queda en Niebla
              Profunda.
            </p>
          </div>
          <div className="rounded-xl border border-stone-800 bg-[#13161E] p-5 space-y-2">
            <div className="flex items-center gap-2">
              <Flame className="w-4 h-4 text-amber-400" />
              <h3 className="text-base font-semibold text-stone-100">02. Habilidades y Escudos</h3>
            </div>
            <p className="text-sm text-stone-400 leading-relaxed">
              Tanto tú como el enemigo usáis Almas para activar escudos que rebotan capturas,
              aturdir piezas rivales, encender Hogueras o cubrir aliados en Velo de Niebla.
            </p>
          </div>
          <div className="rounded-xl border border-stone-800 bg-[#13161E] p-5 space-y-2">
            <h3 className="text-base font-semibold text-stone-100">03. Caída del Señor</h3>
            <p className="text-sm text-stone-400 leading-relaxed">
              El movimiento sigue las reglas clásicas del ajedrez. La partida termina de inmediato al
              abatir al Señor de la Ceniza (Rey) del rival, incluso si acechaba desde la niebla.
            </p>
          </div>
        </div>
      </section>
        </div>

        {/* Side Column: Recent Matches + Ash Feats */}
        <aside className="lg:col-span-4 space-y-6">
          {/* Last 5 Matches History */}
          <section
            aria-label="Historial de partidas recientes"
            className="rounded-xl border border-stone-800 bg-[#13161E] p-6 space-y-5"
          >
            <div className="flex items-center justify-between gap-3 border-b border-stone-800 pb-3">
              <div className="flex items-center gap-2">
                <History className="w-4 h-4 text-amber-400 shrink-0" />
                <h2 className="font-display text-lg font-bold text-stone-100">
                  Historial Reciente
                </h2>
              </div>
              <span className="text-xs font-mono-num text-stone-400">
                {matchHistory.length}/5
              </span>
            </div>

            {matchHistory.length === 0 ? (
              <div className="py-6 text-center space-y-2">
                <p className="text-sm font-medium text-stone-300">
                  Sin duelos finalizados todavía
                </p>
                <p className="text-xs text-stone-500 leading-relaxed">
                  Completa una partida en línea o contra el Señor de la Ceniza (IA) para registrar
                  aquí tus últimas 5 batallas.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-stone-800/80">
                {matchHistory.map((entry) => {
                  const isWin = entry.result === 'Victoria';
                  return (
                    <div key={entry.id} className="py-3.5 first:pt-0 last:pb-0 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 text-sm font-semibold ${
                            isWin ? 'text-amber-300' : 'text-rose-400'
                          }`}
                        >
                          {isWin ? (
                            <Trophy className="w-3.5 h-3.5 shrink-0" />
                          ) : (
                            <Skull className="w-3.5 h-3.5 shrink-0" />
                          )}
                          {entry.result}
                        </span>
                        <span className="text-xs font-mono-num text-stone-400">
                          {formatFinishedDate(entry.finishedAt)}
                        </span>
                      </div>

                      <div className="text-xs text-stone-300 truncate">
                        vs <span className="font-medium text-stone-100">{entry.opponentName}</span>
                      </div>

                      <div className="text-[11px] text-stone-500 font-mono-num">
                        {entry.turns} turnos · {entry.isPractice ? 'Práctica IA' : 'Duelo Online'} ·
                        Sala {entry.roomId}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Permanent Ash Feats Panel */}
          <section
            id="hazanas"
            aria-label="Hazañas de Ceniza"
            className="rounded-xl border border-stone-800 bg-[#13161E] p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-3 border-b border-stone-800 pb-3">
              <div className="flex items-center gap-2">
                <Award className="w-4 h-4 text-amber-400 shrink-0" />
                <h2 className="font-display text-lg font-bold text-stone-100">
                  Hazañas de Ceniza
                </h2>
              </div>
              <span className="text-xs font-mono-num text-amber-300">
                {unlockedFeatsCount}/{ASH_FEATS_LIST.length}
              </span>
            </div>

            <div className="text-xs font-mono-num text-stone-400 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>Victorias: {ashFeats.totalWins}</span>
              <span aria-hidden="true">·</span>
              <span>Bajas: {ashFeats.totalCaptures}</span>
              <span aria-hidden="true">·</span>
              <span>Habilidades: {ashFeats.totalAbilitiesUsed}</span>
            </div>

            <div className="divide-y divide-stone-800/80">
              {featEntries.map(({ feat, status }) => (
                <div key={feat.id} className="py-3.5 first:pt-0 last:pb-0 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <h3
                        className={`text-sm font-semibold ${
                          status.unlocked ? 'text-stone-100' : 'text-stone-300'
                        }`}
                      >
                        {feat.title}
                      </h3>
                      <p className="text-xs text-stone-400 leading-relaxed">{feat.description}</p>
                    </div>
                    {status.unlocked ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-300 whitespace-nowrap shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        Lograda
                      </span>
                    ) : (
                      <span className="text-xs font-mono-num text-stone-400 whitespace-nowrap shrink-0">
                        {status.current}/{status.target}
                      </span>
                    )}
                  </div>

                  <div
                    className="h-1.5 w-full bg-[#0B0C10] rounded-sm overflow-hidden border border-stone-800/80"
                    role="progressbar"
                    aria-valuenow={status.current}
                    aria-valuemin={0}
                    aria-valuemax={status.target}
                    aria-label={feat.title}
                  >
                    <div
                      className={`h-full transition-all duration-300 ${
                        status.unlocked ? 'bg-amber-400' : 'bg-amber-600/75'
                      }`}
                      style={{ width: `${status.percent}%` }}
                    />
                  </div>

                  {status.unlocked && status.unlockedAt && (
                    <div className="text-[11px] font-mono-num text-stone-500">
                      Forjada · {formatFinishedDate(status.unlockedAt)}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {hasAnyFeatProgress && (
              <div className="pt-3 border-t border-stone-800/80 flex items-center justify-between gap-2">
                {!confirmResetFeats ? (
                  <button
                    type="button"
                    onClick={() => setConfirmResetFeats(true)}
                    className="inline-flex items-center gap-1.5 text-xs text-stone-400 hover:text-stone-200 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                    Reiniciar hazañas
                  </button>
                ) : (
                  <div className="w-full flex items-center justify-between gap-2">
                    <span className="text-xs text-rose-300">¿Borrar hitos guardados?</span>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          onResetFeats();
                          setConfirmResetFeats(false);
                        }}
                        className="px-2.5 py-1 rounded bg-rose-700 hover:bg-rose-600 text-white text-xs font-semibold cursor-pointer"
                      >
                        Confirmar
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmResetFeats(false)}
                        className="px-2.5 py-1 rounded bg-stone-800 hover:bg-stone-700 text-stone-200 text-xs font-semibold cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>
        </aside>
      </div>
    </main>
  );
}
