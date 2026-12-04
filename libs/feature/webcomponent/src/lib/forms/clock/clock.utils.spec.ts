import {
  angleOf,
  formatTime,
  handAngles,
  keyboardMove,
  minuteFromAngle,
  moveHourHand,
  moveMinuteHand,
  normalizeStep,
  normalizeTime,
} from './clock.utils'

describe('clock.utils', () => {
  it('normalise heures (0–11) et minutes (0–59)', () => {
    expect(normalizeTime(15, 30)).toEqual({ hours: 3, minutes: 30 })
    expect(normalizeTime(11, 75)).toEqual({ hours: 0, minutes: 15 })
    expect(normalizeTime(-1, -5)).toEqual({ hours: 10, minutes: 55 })
    expect(normalizeTime('x', undefined)).toEqual({ hours: 0, minutes: 0 })
  })

  it('normalise le pas', () => {
    expect(normalizeStep(5)).toBe(5)
    expect(normalizeStep(0)).toBe(1)
    expect(normalizeStep(99)).toBe(30)
    expect(normalizeStep('abc')).toBe(1)
    expect(normalizeStep(7)).toBe(6)
    expect(normalizeStep(25)).toBe(20)
  })

  it('mesure les angles dans le sens horaire depuis midi (y vers le bas)', () => {
    expect(angleOf(0, -1)).toBeCloseTo(0)
    expect(angleOf(1, 0)).toBeCloseTo(90)
    expect(angleOf(0, 1)).toBeCloseTo(180)
    expect(angleOf(-1, 0)).toBeCloseTo(270)
  })

  it("calcule l'angle des aiguilles", () => {
    expect(handAngles({ hours: 3, minutes: 30 }, true)).toEqual({ hour: 105, minute: 180 })
    expect(handAngles({ hours: 3, minutes: 30 }, false)).toEqual({ hour: 90, minute: 180 })
  })

  it('arrondit la minute au pas', () => {
    expect(minuteFromAngle(91, 1)).toBe(15)
    expect(minuteFromAngle(100, 5)).toBe(15)
    expect(minuteFromAngle(358, 5)).toBe(0)
  })

  it('change l’heure quand l’aiguille des minutes franchit midi (aiguilles liées)', () => {
    expect(moveMinuteHand({ hours: 3, minutes: 55 }, 5, true)).toEqual({ hours: 4, minutes: 5 })
    expect(moveMinuteHand({ hours: 0, minutes: 5 }, 55, true)).toEqual({ hours: 11, minutes: 55 })
    expect(moveMinuteHand({ hours: 3, minutes: 55 }, 5, false)).toEqual({ hours: 3, minutes: 5 })
    expect(moveMinuteHand({ hours: 3, minutes: 10 }, 40, true)).toEqual({ hours: 3, minutes: 40 })
  })

  it("place l'aiguille des heures en tenant compte des minutes", () => {
    // 3 h 30 : l'aiguille des heures est à 105° ; la viser donne bien 3
    expect(moveHourHand({ hours: 0, minutes: 30 }, 105, true)).toEqual({ hours: 3, minutes: 30 })
    expect(moveHourHand({ hours: 0, minutes: 0 }, 355, false)).toEqual({ hours: 0, minutes: 0 })
    expect(moveHourHand({ hours: 0, minutes: 0 }, 80, false)).toEqual({ hours: 3, minutes: 0 })
  })

  it('gère le clavier', () => {
    expect(keyboardMove({ hours: 3, minutes: 55 }, 'minute', 'ArrowUp', 5, true)).toEqual({ hours: 4, minutes: 0 })
    expect(keyboardMove({ hours: 0, minutes: 0 }, 'minute', 'ArrowDown', 5, true)).toEqual({ hours: 11, minutes: 55 })
    expect(keyboardMove({ hours: 3, minutes: 37 }, 'minute', 'ArrowUp', 5, false)).toEqual({ hours: 3, minutes: 40 })
    expect(keyboardMove({ hours: 11, minutes: 0 }, 'hour', 'ArrowUp', 5, true)).toEqual({ hours: 0, minutes: 0 })
    expect(keyboardMove({ hours: 3, minutes: 0 }, 'minute', 'PageUp', 5, true)).toEqual({ hours: 3, minutes: 15 })
    expect(keyboardMove({ hours: 3, minutes: 20 }, 'minute', 'Home', 5, true)).toEqual({ hours: 3, minutes: 0 })
    expect(keyboardMove({ hours: 3, minutes: 0 }, 'hour', 'Enter', 5, true)).toBeNull()
  })

  it("écrit l'heure", () => {
    expect(formatTime({ hours: 0, minutes: 5 })).toBe('12 h 05')
    expect(formatTime({ hours: 3, minutes: 40 })).toBe('3 h 40')
  })
})
