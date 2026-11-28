import type { PieceKind } from '../shared/gameTypes';

export const ARENA_BACKDROP_SRC = '/src/assets/images/arena_backdrop_1795860783810.jpg';

export const PIECE_ART_SRC: Record<PieceKind, string> = {
  pawn: '/src/assets/images/piece_pawn_1795861924045.jpg',
  rook: '/src/assets/images/piece_rook_1795861924503.jpg',
  knight: '/src/assets/images/piece_knight_1795861924134.jpg',
  bishop: '/src/assets/images/piece_bishop_1795861924801.jpg',
  queen: '/src/assets/images/piece_queen_1795861925526.jpg',
  king: '/src/assets/images/piece_king_1795861925400.jpg',
};
