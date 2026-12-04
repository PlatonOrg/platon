import {
  backgroundFor,
  cellLabel,
  identityOrder,
  isSolved,
  isValidOrder,
  moveFocus,
  normalizeOrder,
  normalizeSize,
  puzzleHeight,
  swap,
} from './puzzle.utils'

describe('puzzle.utils', () => {
  it('normalise le nombre de lignes et de colonnes', () => {
    expect(normalizeSize(4)).toBe(4)
    expect(normalizeSize('2')).toBe(2)
    expect(normalizeSize(0)).toBe(3)
    expect(normalizeSize('abc')).toBe(3)
    expect(normalizeSize(99)).toBe(12)
  })

  it("donne l'identité pour un ordre vide ou absent", () => {
    expect(identityOrder(4)).toEqual([0, 1, 2, 3])
    expect(normalizeOrder([], 4)).toEqual([0, 1, 2, 3])
    expect(normalizeOrder(undefined, 3)).toEqual([0, 1, 2])
    expect(normalizeOrder('x', 2)).toEqual([0, 1])
  })

  it('garde un ordre valide tel quel', () => {
    expect(normalizeOrder([2, 0, 3, 1], 4)).toEqual([2, 0, 3, 1])
    expect(normalizeOrder(['2', '0', '1'], 3)).toEqual([2, 0, 1])
  })

  it('répare doublons, valeurs hors bornes et mauvaise longueur', () => {
    expect(normalizeOrder([1, 1, 1, 1], 4)).toEqual([1, 0, 2, 3])
    expect(normalizeOrder([3, -1, 9, 0.5], 4)).toEqual([3, 0, 1, 2])
    expect(normalizeOrder([2, 0], 4)).toEqual([2, 0, 1, 3])
    expect(normalizeOrder([0, 1, 2, 3, 4, 5], 3)).toEqual([0, 1, 2])
    expect(normalizeOrder([null, 'a', 1], 3)).toEqual([0, 2, 1])
    for (const bad of [[5, 5, 5], [], [2, 2, 0, 7, 1], [1.2, NaN, Infinity]]) {
      expect(isValidOrder(normalizeOrder(bad, 5), 5)).toBe(true)
    }
  })

  it('reconnaît une permutation valide', () => {
    expect(isValidOrder([1, 0, 2], 3)).toBe(true)
    expect(isValidOrder([1, 1, 2], 3)).toBe(false)
    expect(isValidOrder([0, 1], 3)).toBe(false)
    expect(isValidOrder([0, 1, 3], 3)).toBe(false)
  })

  it('échange deux morceaux sans modifier le tableau donné', () => {
    const order = [0, 1, 2, 3]
    expect(swap(order, 0, 3)).toEqual([3, 1, 2, 0])
    expect(order).toEqual([0, 1, 2, 3])
    expect(swap(order, 1, 1)).toEqual([0, 1, 2, 3])
    expect(swap(order, -1, 9)).toEqual([0, 1, 2, 3])
  })

  it('détecte un puzzle résolu', () => {
    expect(isSolved([0, 1, 2, 3])).toBe(true)
    expect(isSolved([1, 0, 2, 3])).toBe(false)
    expect(isSolved([])).toBe(false)
    expect(isSolved(swap(swap([0, 1, 2], 0, 2), 2, 0))).toBe(true)
  })

  it('déplace le focus au clavier sans sortir de la grille', () => {
    // grille 2 × 3 : positions 0 1 2 / 3 4 5
    expect(moveFocus(0, 'ArrowRight', 2, 3)).toBe(1)
    expect(moveFocus(2, 'ArrowRight', 2, 3)).toBe(2)
    expect(moveFocus(0, 'ArrowLeft', 2, 3)).toBe(0)
    expect(moveFocus(1, 'ArrowDown', 2, 3)).toBe(4)
    expect(moveFocus(4, 'ArrowDown', 2, 3)).toBe(4)
    expect(moveFocus(4, 'ArrowUp', 2, 3)).toBe(1)
    expect(moveFocus(4, 'Home', 2, 3)).toBe(3)
    expect(moveFocus(3, 'End', 2, 3)).toBe(5)
    expect(moveFocus(4, 'Home', 2, 3, true)).toBe(0)
    expect(moveFocus(0, 'End', 2, 3, true)).toBe(5)
    expect(moveFocus(0, 'Enter', 2, 3)).toBeNull()
  })

  it("calcule la portion d'image de chaque morceau", () => {
    expect(backgroundFor(0, 3, 3)).toEqual({ size: '300% 300%', position: '0% 0%' })
    expect(backgroundFor(4, 3, 3)).toEqual({ size: '300% 300%', position: '50% 50%' })
    expect(backgroundFor(8, 3, 3)).toEqual({ size: '300% 300%', position: '100% 100%' })
    expect(backgroundFor(5, 2, 4)).toEqual({ size: '400% 200%', position: '33.333% 100%' })
    expect(backgroundFor(2, 1, 3)).toEqual({ size: '300% 100%', position: '100% 0%' })
    expect(backgroundFor(1, 2, 1)).toEqual({ size: '100% 200%', position: '0% 100%' })
  })

  it('calcule la hauteur du puzzle', () => {
    expect(puzzleHeight(360, 200)).toBe(200)
    expect(puzzleHeight(360, 0, 800, 600)).toBe(270)
    expect(puzzleHeight(360, undefined, 400, 400)).toBe(360)
    expect(puzzleHeight(360, 0)).toBeNull()
  })

  it('écrit le libellé des cases', () => {
    expect(cellLabel(3, 6)).toBe('Position 4 : morceau 7')
    expect(cellLabel(0, 2, 'Soit x > 0')).toBe('Position 1 : Soit x > 0')
    expect(cellLabel(0, 2, '')).toBe('Position 1 : morceau 3')
  })
})
