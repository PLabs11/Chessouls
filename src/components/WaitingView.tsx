import { useState } from 'react';
import { Check, Copy, Users } from 'lucide-react';
import type { ClientRoomState } from '../shared/gameTypes';

interface WaitingViewProps {
  room: ClientRoomState;
  onLeaveRoom: () => void;
}

export function WaitingView({ room, onLeaveRoom }: WaitingViewProps) {
  const [copied, setCopied] = useState(false);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(room.roomId);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <main className="max-w-[900px] mx-auto px-6 py-16">
      <div className="rounded-xl border border-stone-800 bg-[#13161E] p-8 md:p-10 text-center space-y-6">
        <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-stone-900 border border-stone-800 text-amber-400">
          <Users className="w-6 h-6" />
        </div>

        <div className="space-y-2">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-stone-100">
            {room.roomName}
          </h1>
          <p className="text-sm text-stone-400 max-w-md mx-auto">
            Comparte esta señal de invocación de 5 caracteres con tu rival. El tablero de ceniza
            comenzará en cuanto cruce la niebla.
          </p>
        </div>

        <div className="inline-flex items-center gap-4 px-6 py-4 rounded-xl bg-[#0B0C10] border border-stone-800">
          <span className="font-mono-num text-3xl font-bold tracking-[0.22em] text-amber-400">
            {room.roomId}
          </span>
          <button
            type="button"
            onClick={handleCopyCode}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-stone-800 hover:bg-stone-700 text-xs font-semibold text-stone-100 transition-colors cursor-pointer whitespace-nowrap"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            {copied ? 'Copiado' : 'Copiar Código'}
          </button>
        </div>

        <div className="text-xs text-stone-400">
          {room.isPrivate
            ? 'Sala privada · Solo accesible mediante este código'
            : 'Sala pública · Visible en la lista de salas abiertas'}
        </div>

        <div className="pt-2">
          <button
            type="button"
            onClick={onLeaveRoom}
            className="px-5 py-2.5 rounded-lg bg-stone-900 hover:bg-stone-800 border border-stone-700 text-sm font-medium text-stone-300 transition-colors cursor-pointer"
          >
            Cancelar y Volver
          </button>
        </div>
      </div>
    </main>
  );
}
