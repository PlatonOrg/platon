import { describeBoard, describeElement } from './jsx.utils'

const pt = (x: number, y: number) => ({ X: () => x, Y: () => y })

describe('describeElement', () => {
  it('décrit une droite et son prolongement', () => {
    const line = {
      elType: 'line',
      point1: pt(0, 0),
      point2: pt(1, 2),
      visProp: { straightfirst: true, straightlast: true },
    }
    expect(describeElement(line)).toEqual({
      type: 'line',
      points: [
        [0, 0],
        [1, 2],
      ],
      extent: 'line',
    })
    const ray = { ...line, visProp: { straightfirst: false, straightlast: true } }
    expect(describeElement(ray)?.extent).toBe('ray')
  })

  it('remplace le point à l’infini d’une parallèle par un point de la droite', () => {
    const ideal = { X: () => 1, Y: () => 2, coords: { usrCoords: [0, 1, 2] } }
    const par = {
      elType: 'parallel',
      point1: pt(3, 1),
      point2: ideal,
      visProp: { straightfirst: true, straightlast: true },
    }
    expect(describeElement(par)?.points).toEqual([
      [3, 1],
      [4, 3],
    ])
  })

  it('décrit un cercle par son centre et son rayon', () => {
    expect(describeElement({ elType: 'circle', center: pt(1, 1), Radius: () => 2 })).toEqual({
      type: 'circle',
      points: [[1, 1]],
      radius: 2,
    })
  })

  it('retire le sommet répété à la fin d’un polygone fermé', () => {
    const A = pt(0, 0)
    const poly = { elType: 'polygon', vertices: [A, pt(2, 0), pt(1, 1), A] }
    expect(describeElement(poly)?.points).toEqual([
      [0, 0],
      [2, 0],
      [1, 1],
    ])
  })

  it('échantillonne une courbe à au plus N points', () => {
    const xs = Array.from({ length: 200 }, (_, i) => i)
    const curve = { elType: 'curve', dataX: xs, dataY: xs.map((x) => x * x) }
    const d = describeElement(curve, 10)
    expect(d?.points?.length).toBe(10)
    expect(d?.points?.[0]).toEqual([0, 0])
    expect(d?.points?.[9]).toEqual([199, 199 * 199])
  })

  it('ignore les points, les côtés de polygone et les éléments en erreur', () => {
    expect(describeElement({ elType: 'point' })).toBeNull()
    expect(describeElement({ elType: 'segment', parentPolygon: {}, point1: pt(0, 0), point2: pt(1, 1) })).toBeNull()
    expect(describeElement({ elType: 'circle', center: null, Radius: () => 1 })).toBeNull()
  })
})

describe('describeBoard', () => {
  it('ne garde que les objets nommés ; pour un nom en double, le dernier créé', () => {
    const board = {
      objectsList: [
        { elType: 'slider', name: 'k', Value: () => 1.5 },
        { elType: 'slider', name: '', Value: () => 2 },
        { elType: 'slider', name: 'k', Value: () => 3 },
      ],
    }
    expect(describeBoard(board)).toEqual({ k: { type: 'slider', value: 3 } })
  })
})
