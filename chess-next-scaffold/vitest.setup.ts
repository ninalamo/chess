/** Global vitest setup — registers mocks for all tests. */
import { vi } from 'vitest';

// Create the mock module with our deterministic move data and register it globally.
const mockMoves: Record<string, any[]> = {
  e4: [{ from: 'e4', to: 'e5', isCapture: false, isPromotion: false }],
  a6: [{ from: 'a6', to: 'a7', isCapture: false, isPromotion: true }],
  a7: [{ from: 'a7', to: 'a8', isCapture: false, isPromotion: true }],
};

vi.mock('./src/__mocks__/logic-chess-core', () => ({
  getLegalMovesFromSquare: (square: string) => mockMoves[square] ?? [],
  isPromotionMove: () => false,
  applyMove: () => '8/8/8/8/8/8/8/8 w - - 0 1',
  resetMockBoard: () => {},
}));
