import {
  TileRules,
  cellAriaLabel,
  clampInt,
  countFilled,
  cycleCell,
  fixedSet,
  keyboardNavigate,
  nextColor,
  normalizeColors,
  normalizeGrid,
  normalizeLabels,
  normalizeSize,
  setCell,
  textToneFor,
} from './tile-grid.utils'

const free: TileRules = { fixed: new Set(), maxSelected: 0 }

describe('tile-grid.utils', () => {
  it('complète la grille avec des 0', () => {
    expect(normalizeGrid([], 2, 3)).toEqual([
      [0, 0, 0],
      [0, 0, 0],
    ])
    expect(normalizeGrid([[1], [0, 2, 1, 1], 'x'], 3, 2, 3)).toEqual([
      [1, 0],
      [0, 2],
      [0, 0],
    ])
    expect(normalizeGrid(undefined, 1, 2)).toEqual([[0, 0]])
  })

  it('remplace par 0 les valeurs hors palette ou non entières', () => {
    expect(normalizeGrid([[1, 5, -1, 1.5, 'a', null]], 1, 6, 3)).toEqual([[1, 0, 0, 0, 0, 0]])
    expect(normalizeGrid([['2']], 1, 1, 3)).toEqual([[2]])
  })

  it('ne modifie pas le tableau reçu', () => {
    const src = [[1, 0]]
    const g = normalizeGrid(src, 1, 2)
    g[0][0] = 0
    expect(src).toEqual([[1, 0]])
  })

  it('normalise tailles, palette et libellés', () => {
    expect(normalizeSize(0, 4)).toBe(1)
    expect(normalizeSize(99, 4)).toBe(50)
    expect(normalizeSize('abc', 4)).toBe(4)
    expect(normalizeSize(null, 6)).toBe(6)
    expect(clampInt('7', 0, 10, 0)).toBe(7)
    expect(normalizeColors(undefined)).toHaveLength(2)
    expect(normalizeColors([])).toHaveLength(2)
    expect(normalizeColors(['white'])).toEqual(['white', 'var(--brand-color-primary, #1976d2)'])
    expect(normalizeColors(['white', 'red', null])).toEqual(['white', 'red', 'transparent'])
    expect(normalizeLabels([['a', 3]], 2, 2)).toEqual([
      ['a', '3'],
      ['', ''],
    ])
  })

  it('fait tourner les couleurs dans les deux sens', () => {
    expect(nextColor(0, 2)).toBe(1)
    expect(nextColor(1, 2)).toBe(0)
    expect(nextColor(2, 3)).toBe(0)
    expect(nextColor(0, 3, -1)).toBe(2)
    expect(nextColor(1, 3, -1)).toBe(0)
  })

  it('colorie une case sans muter la grille', () => {
    const g = normalizeGrid([], 2, 2)
    const n = cycleCell(g, 0, 1, 1, 2, free)
    expect(n).toEqual([
      [0, 1],
      [0, 0],
    ])
    expect(g).toEqual([
      [0, 0],
      [0, 0],
    ])
    expect(cycleCell(n!, 0, 1, 1, 2, free)).toEqual([
      [0, 0],
      [0, 0],
    ])
    expect(cycleCell(g, 0, 0, -1, 3, free)).toEqual([
      [2, 0],
      [0, 0],
    ])
    expect(cycleCell(g, 5, 0, 1, 2, free)).toBeNull()
  })

  it('setCell renvoie null si rien ne change', () => {
    expect(setCell([[1]], 0, 0, 1, free)).toBeNull()
    expect(setCell([[0]], 0, 0, 1, free)).toEqual([[1]])
  })

  it('refuse de modifier une case fixe', () => {
    const rules: TileRules = { fixed: fixedSet([[0, 0], 'x', [1], [1, 1.5]]), maxSelected: 0 }
    expect(rules.fixed.size).toBe(1)
    expect(cycleCell([[1, 0]], 0, 0, 1, 2, rules)).toBeNull()
    expect(cycleCell([[1, 0]], 0, 1, 1, 2, rules)).toEqual([[1, 1]])
  })

  it('respecte maxSelected', () => {
    const rules: TileRules = { fixed: new Set(), maxSelected: 2 }
    const g = [[1, 1, 0]]
    expect(countFilled(g)).toBe(2)
    expect(cycleCell(g, 0, 2, 1, 2, rules)).toBeNull() // 3e case refusée
    expect(cycleCell(g, 0, 0, 1, 2, rules)).toEqual([[0, 1, 0]]) // on peut vider
    expect(cycleCell([[1, 1, 0]], 0, 0, 1, 3, rules)).toEqual([[2, 1, 0]]) // on peut changer de couleur
    expect(cycleCell(g, 0, 2, 1, 2, free)).toEqual([[1, 1, 1]])
  })

  it('navigue au clavier en restant dans la grille', () => {
    expect(keyboardNavigate([0, 0], 'ArrowRight', 3, 4)).toEqual([0, 1])
    expect(keyboardNavigate([0, 0], 'ArrowLeft', 3, 4)).toEqual([0, 0])
    expect(keyboardNavigate([0, 0], 'ArrowUp', 3, 4)).toEqual([0, 0])
    expect(keyboardNavigate([2, 3], 'ArrowDown', 3, 4)).toEqual([2, 3])
    expect(keyboardNavigate([1, 1], 'ArrowDown', 3, 4)).toEqual([2, 1])
    expect(keyboardNavigate([1, 2], 'Home', 3, 4)).toEqual([1, 0])
    expect(keyboardNavigate([1, 2], 'End', 3, 4)).toEqual([1, 3])
    expect(keyboardNavigate([1, 2], 'Home', 3, 4, true)).toEqual([0, 0])
    expect(keyboardNavigate([1, 2], 'End', 3, 4, true)).toEqual([2, 3])
    expect(keyboardNavigate([1, 2], 'PageUp', 3, 4)).toEqual([0, 2])
    expect(keyboardNavigate([1, 2], 'PageDown', 3, 4)).toEqual([2, 2])
    expect(keyboardNavigate([1, 2], 'a', 3, 4)).toBeNull()
  })

  it('décrit les cases pour les lecteurs d’écran', () => {
    expect(cellAriaLabel(1, 2, 1, 2, false)).toBe('Ligne 2, colonne 3, coloriée')
    expect(cellAriaLabel(0, 0, 0, 2, false)).toBe('Ligne 1, colonne 1, vide')
    expect(cellAriaLabel(0, 0, 2, 3, true, '12')).toBe('Ligne 1, colonne 1, « 12 », couleur 2, non modifiable')
  })

  it('choisit un texte lisible selon le fond', () => {
    expect(textToneFor('rgb(25, 118, 210)')).toBe('light')
    expect(textToneFor('rgb(255, 235, 59)')).toBe('dark')
    expect(textToneFor('rgba(0, 0, 0, 0)')).toBeNull()
    expect(textToneFor('transparent')).toBeNull()
  })
})
