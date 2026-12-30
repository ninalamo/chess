import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock('localStorage', () =>({
  getItem: vi.fn(),
  setItem: vi.fn(),
  removeItem: vi.fn(),
  clear: vi.fn(),
  key: vi.fn(),
  length: 0,
}))

import { getCachedSprites, storeSprites, isCacheStale, clearCache } from '@/lib/pvp/sprite-cache'

describe('sprite-cache', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('getCachedSprites', () => {
    it('returns null when no cache exists', () => {
      localStorage.getItem.mockReturnValue(null)
      const result = getCachedSprites()
      expect(result).toBeNull()
    })

    it('returns cached data when cache is valid v1', () => {
      const mockSprites = {
        pawn: 'https://example.com/pawn.png',
        knight: 'https://example.com/knight.png',
        bishop: 'https://example.com/bishop.png',
        rook: 'https://example.com/rook.png',
        queen: 'https://example.com/queen.png',
        king: 'https://example.com/king.png',
      }
      localStorage.getItem.mockReturnValue(
        JSON.stringify({
          version: 'v1',
          sprites: mockSprites,
        })
      )
      const result = getCachedSprites()
      expect(result).toEqual(mockSprites)
    })

    it('clears stale cache and returns null when version mismatch', () => {
      localStorage.getItem.mockReturnValue(
        JSON.stringify({
          version: 'v0',
          sprites: {},
        })
      )
      const result = getCachedSprites()
      expect(result).toBeNull()
      expect(localStorage.removeItem).toHaveBeenCalledWith('pokemon-sprite-cache-v1')
    })

    it('clears corrupt cache and returns null', () => {
      localStorage.getItem.mockReturnValue('not valid json')
      const result = getCachedSprites()
      expect(result).toBeNull()
      expect(localStorage.removeItem).toHaveBeenCalledWith('pokemon-sprite-cache-v1')
    })
  })

  describe('storeSprites', () => {
    it('stores data in localStorage with correct key', () => {
      const mockSprites = {
        pawn: 'https://example.com/pawn.png',
        knight: 'https://example.com/knight.png',
        bishop: 'https://example.com/bishop.png',
        rook: 'https://example.com/rook.png',
        queen: 'https://example.com/queen.png',
        king: 'https://example.com/king.png',
      }
      localStorage.setItem.mockReset()
      localStorage.setItem.mockReturnValue(undefined)
      storeSprites(mockSprites as any)
      expect(localStorage.setItem).toHaveBeenCalledWith('pokemon-sprite-cache-v1', expect.any(String))
    })
  })

  describe('isCacheStale', () => {
    it('returns true when no cache exists', () => {
      localStorage.getItem.mockReturnValue(null)
      const result = isCacheStale()
      expect(result).toBe(true)
    })

    it('returns true when version mismatch', () => {
      localStorage.getItem.mockReturnValue(JSON.stringify({ version: 'v2' }))
      const result = isCacheStale()
      expect(result).toBe(true)
    })

    it('returns false when cache is valid v1', () => {
      localStorage.getItem.mockReturnValue(JSON.stringify({ version: 'v1' }))
      const result = isCacheStale()
      expect(result).toBe(false)
    })
  })

  describe('clearCache', () => {
    it('clears the localStorage cache', () => {
      clearCache()
      expect(localStorage.removeItem).toHaveBeenCalledWith('pokemon-sprite-cache-v1')
    })
  })
})