import { ChessGame, type MoveInput, type MoveOutcome, type Color } from '../types';
import { expect, describe, it } from 'vitest';

describe('ChessGame', () => {
  describe('constructor', () => {
    it('defaults to White to move', () => {
      const game = new ChessGame();
      expect(game.currentTurn).toBe('w');
      expect(game.playerColor).toBe('w');
    });

    it('accepts activeColor option', () => {
      const game = new ChessGame({ activeColor: 'b' });
      expect(game.playerColor).toBe('b');
      expect(game.currentTurn).toBe('w');
    });
  });

  describe('fromMoves', () => {
    it('replays moves from starting position', () => {
      const moves: MoveInput[] = [
        { from: [4, 1], to: [4, 3] }, // e2→e4
        { from: [4, 6], to: [4, 4] }, // e7→e5
      ];
      const game = ChessGame.fromMoves(moves, 'w');
      expect(game).toBeDefined();
      expect(game.currentTurn).toBe('w');
    });
  });

  describe('move', () => {
    it('rejects out-of-turn attempts', () => {
      const game = new ChessGame();
      const result = game.move('b', { from: [4, 1], to: [4, 3] });
      expect(result.gameOver).toBeFalsy();
      expect(result.error).toBe('out-of-turn');
    });

    it('rejects opponent-piece moves', () => {
      const game = new ChessGame();
      const result = game.move('w', { from: [4, 6], to: [4, 4] });
      expect(result.gameOver).toBeFalsy();
      expect(result.error).toBe('opponent-piece');
    });

    it('rejects illegal moves', () => {
      const game = new ChessGame();
      const result = game.move('w', { from: [0, 0], to: [7, 7] });
      expect(result.gameOver).toBeFalsy();
      expect(result.error).toBe('illegal-move');
    });

    it('allows valid pawn moves from starting position', () => {
      const game = new ChessGame();
      const result = game.move('w', { from: [4, 1], to: [4, 3] });
      expect(result.gameOver).toBeFalsy();
      expect(result.error).toBeUndefined();
    });

    it('returns snapshot with turn switched after valid move', () => {
      const game = new ChessGame();
      const result = game.move('w', { from: [4, 1], to: [4, 3] });
      expect(result.gameOver).toBeFalsy();
      expect(result.error).toBeUndefined();
      const snapshot = game.getSnapshot();
      expect(snapshot).toBeDefined();
      expect(snapshot.turn).toBe('b');
    });
  });

  describe('getSnapshot', () => {
    it('returns correct board state after moves', () => {
      const game = new ChessGame();
      game.move('w', { from: [4, 1], to: [4, 3] });
      game.move('b', { from: [4, 6], to: [4, 4] });
      const snapshot = game.getSnapshot();
      expect(snapshot).toBeDefined();
      expect(snapshot.board).toBeDefined();
      expect(snapshot.board.length).toBe(8);
      expect(snapshot.turn).toBe('w');
      expect(snapshot.status).toBe('ongoing');
    });

    it('detects turn after move', () => {
      const game = new ChessGame();
      game.move('w', { from: [4, 1], to: [4, 3] });
      const snapshot = game.getSnapshot();
      expect(snapshot.turn).toBe('b');
    });
  });
});
