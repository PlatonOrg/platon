import {
  clipLine,
  describeObject,
  formatPoint,
  makeObject,
  nearestObject,
  normalizeFrame,
  normalizeObjects,
  snapPoint,
  ticks,
  toFrame,
  toScreen,
} from './draw-input.utils'

const frame = normalizeFrame({ xmin: -10, xmax: 10, ymin: -5, ymax: 5, width: 400, height: 0 })

describe('draw-input.utils', () => {
  it('garde la même échelle sur les deux axes quand height vaut 0', () => {
    expect(frame.height).toBe(200)
    expect(normalizeFrame({ xmin: 3, xmax: 1, ymin: 0, ymax: 0, width: -5 })).toMatchObject({
      xmin: 1,
      xmax: 3,
      ymin: 0,
      ymax: 1,
      width: 400,
    })
  })

  it('convertit repère ↔ écran', () => {
    expect(toScreen(frame, [0, 0])).toEqual([200, 100])
    expect(toScreen(frame, [-10, 5])).toEqual([0, 0])
    expect(toFrame(frame, [400, 200])).toEqual([10, -5])
  })

  it('aimante sur la grille et reste dans le repère', () => {
    expect(snapPoint(frame, [1.26, -0.74], 0.5)).toEqual([1.5, -0.5])
    expect(snapPoint(frame, [1.26, -0.74], 0)).toEqual([1.26, -0.74])
    expect(snapPoint(frame, [12, -9], 1)).toEqual([10, -5])
    // la grille part de 0 même si 0 est hors du repère ; on reste à l'intérieur
    const shifted = normalizeFrame({ xmin: 2.5, xmax: 12.5, ymin: 2.5, ymax: 12.5, width: 100 })
    expect(snapPoint(shifted, [5, 8], 1)).toEqual([5, 8])
    expect(snapPoint(shifted, [12.4, 2.6], 1)).toEqual([12, 3])
    const edge = normalizeFrame({ xmin: -0.5, xmax: 5.5, ymin: -0.5, ymax: 5.5, width: 100 })
    expect(snapPoint(edge, [5.49, -0.49], 1)).toEqual([5, 0])
    const tiny = normalizeFrame({ xmin: 0.2, xmax: 0.8, ymin: 0.2, ymax: 0.8, width: 100 })
    expect(snapPoint(tiny, [0.5, 0.9], 1)).toEqual([0.5, 0.8])
  })

  it('construit les objets et refuse les objets dégénérés', () => {
    expect(
      makeObject('circle', [
        [0, 0],
        [3, 4],
      ])
    ).toEqual({
      type: 'circle',
      points: [
        [0, 0],
        [3, 4],
      ],
      radius: 5,
    })
    expect(
      makeObject('segment', [
        [1, 1],
        [1, 1],
      ])
    ).toBeNull()
    expect(
      makeObject('polygon', [
        [0, 0],
        [1, 0],
      ])
    ).toBeNull()
    expect(
      makeObject('polyline', [
        [0, 0],
        [1, 0],
      ])
    ).toEqual({
      type: 'polyline',
      points: [
        [0, 0],
        [1, 0],
      ],
    })
    expect(makeObject('line', [[0, 0]])).toBeNull()
    expect(
      makeObject('polygon', [
        [2, -2],
        [4, -2],
        [4, -2],
        [4, -4],
        [2, -2],
      ])
    ).toEqual({
      type: 'polygon',
      points: [
        [2, -2],
        [4, -2],
        [4, -4],
      ],
    })
    expect(
      makeObject('polyline', [
        [0, 0],
        [1, 1],
        [1, 1],
      ])
    ).toEqual({
      type: 'polyline',
      points: [
        [0, 0],
        [1, 1],
      ],
    })
  })

  it('nettoie un état venu de l’extérieur', () => {
    const raw = [
      { type: 'point', points: [[1, 2]] },
      {
        type: 'circle',
        points: [
          [0, 0],
          [0, 2],
        ],
        radius: 99,
      },
      { type: 'hexagon', points: [[0, 0]] },
      {
        type: 'segment',
        points: [
          [0, 0],
          ['a', 1],
        ],
      },
      null,
    ]
    expect(normalizeObjects(raw)).toEqual([
      { type: 'point', points: [[1, 2]] },
      {
        type: 'circle',
        points: [
          [0, 0],
          [0, 2],
        ],
        radius: 2,
      },
    ])
    expect(normalizeObjects('nope')).toEqual([])
  })

  it('trouve l’objet le plus proche (gomme)', () => {
    const objects = [
      makeObject('point', [[5, 0]])!,
      makeObject('segment', [
        [-8, 0],
        [-2, 0],
      ])!,
      makeObject('circle', [
        [0, 0],
        [0, 2],
      ])!,
    ]
    expect(nearestObject(frame, objects, toScreen(frame, [5.1, 0.1]))).toBe(0)
    expect(nearestObject(frame, objects, toScreen(frame, [-5, 0.1]))).toBe(1)
    expect(nearestObject(frame, objects, toScreen(frame, [0, -2.05]))).toBe(2)
    expect(nearestObject(frame, objects, toScreen(frame, [8, 4]))).toBe(-1)
    // échelles différentes : le cercle est une ellipse à l'écran
    const stretched = normalizeFrame({ xmin: -5, xmax: 5, ymin: -2, ymax: 2, width: 400, height: 400 })
    const circle = [
      makeObject('circle', [
        [0, 0],
        [1, 0],
      ])!,
    ]
    expect(nearestObject(stretched, circle, toScreen(stretched, [0, 1]))).toBe(0)
    expect(nearestObject(stretched, circle, toScreen(stretched, [1, 0]))).toBe(0)
  })

  it('découpe une droite ou une demi-droite au cadre', () => {
    const a = toScreen(frame, [0, 0])
    const b = toScreen(frame, [1, 1])
    const line = clipLine(frame, a, b, false)!
    expect(line[0][0]).toBeCloseTo(100) // entre en (-5, -5)
    expect(line[1][0]).toBeCloseTo(300) // sort en (5, 5)
    const ray = clipLine(frame, a, b, true)!
    expect(ray[0]).toEqual(a)
    expect(clipLine(frame, [-10, -10], [-20, -10], true)).toBeNull()
  })

  it('produit des graduations et des textes lisibles', () => {
    expect(ticks(-2, 2, 1)).toEqual([-2, -1, 0, 1, 2])
    expect(ticks(0, 100, 1, 10).length).toBeLessThanOrEqual(11)
    expect(formatPoint([1.5, -2])).toBe('(1,5 ; -2)')
    expect(
      describeObject(
        makeObject('circle', [
          [0, 0],
          [0, 1.5],
        ])!
      )
    ).toBe('cercle de centre (0 ; 0) et de rayon 1,5')
  })
})
