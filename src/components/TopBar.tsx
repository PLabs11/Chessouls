import { Volume2, VolumeX } from 'lucide-react';
import type { RoomPhase } from '../shared/gameTypes';

interface TopBarProps {
  inRoom: boolean;
  roomPhase: RoomPhase | null;
  muted: boolean;
  onToggleMute: () => void;
  onLeaveRoom: () => void;
  onNavigateSection: (sectionId: string) => void;
}

export function TopBar({
  inRoom,
  roomPhase,
  muted,
  onToggleMute,
  onLeaveRoom,
  onNavigateSection,
}: TopBarProps) {
  return (
    <header className="w-full border-b border-stone-800/90 bg-[#0B0C10]/95 backdrop-blur-sm sticky top-0 z-30">
      <div className="max-w-[1320px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
        <button
          type="button"
          onClick={() => (inRoom ? onLeaveRoom() : onNavigateSection('inicio'))}
          className="font-display text-lg font-bold tracking-wide text-stone-100 hover:text-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Crónicas del Crisol
        </button>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-stone-400">
          {!inRoom ? (
            <>
              <button
                type="button"
                onClick={() => onNavigateSection('inicio')}
                className="hover:text-stone-100 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Hoguera
              </button>
              <button
                type="button"
                onClick={() => onNavigateSection('salas')}
                className="hover:text-stone-100 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Salas
              </button>
              <button
                type="button"
                onClick={() => onNavigateSection('codice')}
                className="hover:text-stone-100 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Piezas
              </button>
              <button
                type="button"
                onClick={() => onNavigateSection('hazanas')}
                className="hover:text-stone-100 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Hazañas
              </button>
              <button
                type="button"
                onClick={() => onNavigateSection('reglas')}
                className="hover:text-stone-100 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Reglas
              </button>
            </>
          ) : (
            <>
              <span className="text-stone-300 whitespace-nowrap shrink-0">
                {roomPhase === 'WAITING'
                  ? 'Esperando Invocación'
                  : roomPhase === 'PLAYING'
                    ? 'Ajedrez de Ceniza en Curso'
                    : 'Duelo Concluido'}
              </span>
              <button
                type="button"
                onClick={onToggleMute}
                className="inline-flex items-center gap-1.5 hover:text-stone-100 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                {muted ? 'Activar Audio' : 'Silenciar Audio'}
              </button>
            </>
          )}
        </nav>

        <div className="flex items-center shrink-0">
          {inRoom ? (
            <button
              type="button"
              onClick={onLeaveRoom}
              className="px-4 py-2 text-xs font-semibold text-stone-100 bg-stone-800 hover:bg-stone-700 border border-stone-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Abandonar Duelo
            </button>
          ) : (
            <button
              type="button"
              onClick={onToggleMute}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-stone-200 bg-stone-900 hover:bg-stone-800 border border-stone-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              {muted ? 'Audio Desactivado' : 'Audio Activo'}
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
