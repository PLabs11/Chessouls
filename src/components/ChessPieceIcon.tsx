import { useState } from 'react';
import { PIECE_ART_SRC } from '../client/heroAssets';
import { PIECE_NAMES_ES, type PieceKind, type PieceSide } from '../shared/gameTypes';

interface ChessPieceIconProps {
  kind: PieceKind;
  side: PieceSide;
  className?: string;
}

export function ChessPieceIcon({ kind, side, className = 'w-9 h-9' }: ChessPieceIconProps) {
  const isWhite = side === 'white';
  const fill = isWhite ? '#F5C451' : '#C8CEDB';
  const stroke = isWhite ? '#451A03' : '#111827';
  const detail = isWhite ? '#FEF3C7' : '#FB7185';

  return (
    <svg
      viewBox="0 0 64 64"
      className={`${className} drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)] select-none`}
      aria-hidden="true"
    >
      {kind === 'pawn' && (
        <g stroke={stroke} strokeWidth="2.5" strokeLinejoin="round">
          <path d="M18 54h28l-3-7H21l-3 7z" fill={fill} />
          <path d="M24 47l3-17h10l3 17H24z" fill={fill} />
          <circle cx="32" cy="21" r="8" fill={fill} />
          <path d="M28 21h8M32 17v8" stroke={detail} strokeWidth="2" strokeLinecap="round" />
        </g>
      )}

      {kind === 'rook' && (
        <g stroke={stroke} strokeWidth="2.5" strokeLinejoin="round">
          <path d="M15 54h34l-3-7H18l-3 7z" fill={fill} />
          <path d="M20 47l2-23h20l2 23H20z" fill={fill} />
          <path d="M17 24V12h6v5h6v-5h6v5h6v-5h6v12H17z" fill={fill} />
          <path d="M28 36v-6a4 4 0 0 1 8 0v6" stroke={detail} strokeWidth="2" fill="none" />
        </g>
      )}

      {kind === 'knight' && (
        <g stroke={stroke} strokeWidth="2.5" strokeLinejoin="round">
          <path d="M16 54h32l-3-7H19l-3 7z" fill={fill} />
          <path
            d="M21 47c0-11 4-17 9-21l-7-1 3-9 9-5 4-4 3 5c8 3 12 11 10 22l-5 13H21z"
            fill={fill}
          />
          <circle cx="33" cy="20" r="2" fill={detail} stroke="none" />
          <path d="M27 32c4-3 9-3 13 0" stroke={detail} strokeWidth="2" fill="none" />
        </g>
      )}

      {kind === 'bishop' && (
        <g stroke={stroke} strokeWidth="2.5" strokeLinejoin="round">
          <path d="M17 54h30l-3-7H20l-3 7z" fill={fill} />
          <path d="M22 47c0-13 4-23 10-29 6 6 10 16 10 29H22z" fill={fill} />
          <circle cx="32" cy="12" r="4" fill={detail} />
          <path d="M27 29l10-8" stroke={stroke} strokeWidth="2.4" strokeLinecap="round" />
          <path d="M32 34v8M28 38h8" stroke={detail} strokeWidth="2" strokeLinecap="round" />
        </g>
      )}

      {kind === 'queen' && (
        <g stroke={stroke} strokeWidth="2.4" strokeLinejoin="round">
          <path d="M15 54h34l-3-7H18l-3 7z" fill={fill} />
          <path d="M18 47l-5-24 10 9 9-16 9 16 10-9-5 24H18z" fill={fill} />
          <circle cx="13" cy="20" r="2.5" fill={detail} />
          <circle cx="32" cy="13" r="3" fill={detail} />
          <circle cx="51" cy="20" r="2.5" fill={detail} />
          <path d="M25 39h14" stroke={detail} strokeWidth="2" strokeLinecap="round" />
        </g>
      )}

      {kind === 'king' && (
        <g stroke={stroke} strokeWidth="2.4" strokeLinejoin="round">
          <path d="M15 54h34l-3-7H18l-3 7z" fill={fill} />
          <path d="M19 47l-3-18 9 5 7-13 7 13 9-5-3 18H19z" fill={fill} />
          <path d="M32 8v13M26 14h12" stroke={detail} strokeWidth="3" strokeLinecap="round" />
          <path d="M24 39h16" stroke={detail} strokeWidth="2" strokeLinecap="round" />
        </g>
      )}
    </svg>
  );
}

interface ChessPiecePortraitProps {
  kind: PieceKind;
  side: PieceSide;
  className?: string;
  showCornerGlyph?: boolean;
  dimmed?: boolean;
}

export function ChessPiecePortrait({
  kind,
  side,
  className = 'w-11 h-11',
  showCornerGlyph = false,
  dimmed = false,
}: ChessPiecePortraitProps) {
  const [failed, setFailed] = useState(false);
  const isWhite = side === 'white';

  if (failed) {
    return (
      <div
        className={`${className} rounded-full flex items-center justify-center border-2 bg-[#0B0C10] ${
          isWhite ? 'border-amber-400/90' : 'border-rose-400/80'
        } ${dimmed ? 'opacity-65' : ''}`}
      >
        <ChessPieceIcon kind={kind} side={side} className="w-3/4 h-3/4" />
      </div>
    );
  }

  return (
    <div className={`relative ${className} shrink-0 ${dimmed ? 'opacity-65' : ''}`}>
      <img
        src={PIECE_ART_SRC[kind]}
        alt={`${PIECE_NAMES_ES[kind]} (${isWhite ? 'Llama' : 'Abismo'})`}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`w-full h-full rounded-full object-cover border-2 shadow-[0_2px_8px_rgba(0,0,0,0.85)] ${
          isWhite
            ? 'border-amber-400/90 ring-1 ring-amber-300/30'
            : 'border-rose-400/85 ring-1 ring-slate-300/25 grayscale-[28%] contrast-115'
        }`}
      />
      {showCornerGlyph && (
        <span
          className={`pointer-events-none absolute -bottom-1 -left-1 w-4 h-4 rounded-full flex items-center justify-center border bg-[#0B0C10] ${
            isWhite ? 'border-amber-500/80' : 'border-rose-500/80'
          }`}
        >
          <ChessPieceIcon kind={kind} side={side} className="w-3 h-3" />
        </span>
      )}
    </div>
  );
}

export function VeiledMistPiece({ className = 'w-9 h-9' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      className={`${className} drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)] select-none`}
      aria-label="Presencia enemiga oculta en la niebla"
    >
      <defs>
        <linearGradient id="veiledGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#64748B" stopOpacity="0.85" />
          <stop offset="55%" stopColor="#334155" stopOpacity="0.65" />
          <stop offset="100%" stopColor="#0F172A" stopOpacity="0.3" />
        </linearGradient>
      </defs>
      <path
        d="M20 52l4-18c-3-4-4-10-1-15 3-5 15-5 18 0 3 5 2 11-1 15l4 18H20z"
        fill="url(#veiledGrad)"
        stroke="#94A3B8"
        strokeWidth="1.6"
        strokeDasharray="3 2"
      />
      <circle cx="28" cy="22" r="1.8" fill="#FB7185" opacity="0.85" />
      <circle cx="36" cy="22" r="1.8" fill="#FB7185" opacity="0.85" />
      <path
        d="M12 42c6-3 12 2 19-1s14 3 21 0"
        stroke="#CBD5E1"
        strokeOpacity="0.55"
        strokeWidth="3"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}
