/**
 * Logique pure de l'horloge (sans Angular ni DOM), partagée par la vue, le composant et les tests.
 * Les angles sont en degrés, mesurés dans le sens horaire à partir de midi (12 h en haut).
 */

export interface ClockTime {
  hours: number
  minutes: number
}

export type ClockHand = 'hour' | 'minute'

const mod = (n: number, m: number) => ((n % m) + m) % m

const DIVISORS_OF_60 = [1, 2, 3, 4, 5, 6, 10, 12, 15, 20, 30]

/** Pas de l'aiguille des minutes : le plus grand diviseur de 60 (de 1 à 30) qui ne dépasse pas `step`. */
export function normalizeStep(step: unknown): number {
  const n = Math.round(Number(step))
  if (!Number.isFinite(n) || n < 1) return 1
  return DIVISORS_OF_60.filter((d) => d <= n).pop() as number
}

/** Heure et minutes ramenées à des entiers (heures 0–11, minutes 0–59). */
export function normalizeTime(hours: unknown, minutes: unknown): ClockTime {
  let h = Math.round(Number(hours))
  let m = Math.round(Number(minutes))
  if (!Number.isFinite(h)) h = 0
  if (!Number.isFinite(m)) m = 0
  h += Math.floor(m / 60)
  return { hours: mod(h, 12), minutes: mod(m, 60) }
}

/** Angle (degrés, sens horaire depuis midi) d'un point relatif au centre ; y vers le bas (écran). */
export function angleOf(dx: number, dy: number): number {
  const a = (Math.atan2(dx, -dy) * 180) / Math.PI
  return mod(a, 360)
}

/** Angles des deux aiguilles. */
export function handAngles(time: ClockTime, linked: boolean): { hour: number; minute: number } {
  const { hours, minutes } = normalizeTime(time.hours, time.minutes)
  return {
    hour: mod((hours + (linked ? minutes / 60 : 0)) * 30, 360),
    minute: minutes * 6,
  }
}

/** Minute (multiple de `step`) la plus proche d'un angle. */
export function minuteFromAngle(angle: number, step: number): number {
  const s = normalizeStep(step)
  return mod(Math.round(angle / 6 / s) * s, 60)
}

/**
 * Nouvelle heure quand l'aiguille des minutes passe de `prev` à `next` minutes :
 * avec des aiguilles liées, franchir midi dans un sens ou l'autre change l'heure.
 */
export function moveMinuteHand(time: ClockTime, nextMinutes: number, linked: boolean): ClockTime {
  const prev = normalizeTime(time.hours, time.minutes)
  const next = mod(Math.round(nextMinutes), 60)
  let hours = prev.hours
  if (linked) {
    const delta = next - prev.minutes
    if (delta < -30)
      hours += 1 // passage de 59 à 0 : on avance
    else if (delta > 30) hours -= 1 // passage de 0 à 59 : on recule
  }
  return { hours: mod(hours, 12), minutes: next }
}

/** Nouvelle heure quand on place l'aiguille des heures à `angle`. */
export function moveHourHand(time: ClockTime, angle: number, linked: boolean): ClockTime {
  const { minutes } = normalizeTime(time.hours, time.minutes)
  const fractional = angle / 30 - (linked ? minutes / 60 : 0)
  return { hours: mod(Math.round(fractional), 12), minutes }
}

/** Effet d'une touche du clavier sur une aiguille, ou `null` si la touche n'est pas gérée. */
export function keyboardMove(
  time: ClockTime,
  hand: ClockHand,
  key: string,
  step: number,
  linked: boolean
): ClockTime | null {
  const t = normalizeTime(time.hours, time.minutes)
  const s = normalizeStep(step)
  const delta: Record<string, number> = {
    ArrowUp: 1,
    ArrowRight: 1,
    ArrowDown: -1,
    ArrowLeft: -1,
    PageUp: hand === 'minute' ? Math.max(1, Math.round(15 / s)) : 3,
    PageDown: hand === 'minute' ? -Math.max(1, Math.round(15 / s)) : -3,
  }
  if (key === 'Home') return hand === 'minute' ? moveMinuteHand(t, 0, false) : { hours: 0, minutes: t.minutes }
  if (!(key in delta)) return null
  const d = delta[key]
  if (hand === 'hour') return { hours: mod(t.hours + d, 12), minutes: t.minutes }
  // minutes : on avance d'un pas en restant aligné sur la grille du pas
  const aligned = Math.round(t.minutes / s) * s
  const total = t.hours * 60 + aligned + d * s
  if (!linked) return { hours: t.hours, minutes: mod(total, 60) }
  return normalizeTime(Math.floor(total / 60), mod(total, 60))
}

/** Texte lisible de l'heure, pour l'accessibilité : « 3 h 05 ». */
export function formatTime(time: ClockTime): string {
  const { hours, minutes } = normalizeTime(time.hours, time.minutes)
  return `${hours === 0 ? 12 : hours} h ${String(minutes).padStart(2, '0')}`
}
