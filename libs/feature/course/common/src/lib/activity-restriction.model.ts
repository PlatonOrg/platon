export const RestrictionType = {
  DateRange: 'DateRange',
  Correctors: 'Correctors',
  Groups: 'Groups',
  Members: 'Members',
  Others: 'Others',
} as const

export type RestrictionType = (typeof RestrictionType)[keyof typeof RestrictionType]

export interface RestrictionConfig {
  DateRange: {
    start: Date | undefined
    end: Date | undefined
  }
  Members: {
    members?: string[]
  }
  Correctors: {
    correctors?: string[]
  }
  Groups: {
    groups?: string[]
  }
  Others: {
    enabled?: boolean
  }
}

export interface Restriction {
  type: RestrictionType
  config: RestrictionConfig[keyof RestrictionConfig]
}
// ActivityRestrictions
export interface RestrictionList {
  restriction: Restriction[]
}

/** What the restrictions of an activity need to know of a person in its course. */
export interface RestrictionSubject {
  readonly userId: string
  /** The `CourseMembers` rows that hold them: their own, and those of the user groups they belong to. */
  readonly memberIds: ReadonlySet<string>
  /** The course groups (`CourseGroups.id`) they belong to. */
  readonly groupIds: ReadonlySet<string>
}

export interface ActivityDates {
  readonly openAt?: Date
  readonly closeAt?: Date
}

const toDate = (value?: Date | string | null): Date | undefined => {
  if (value === undefined || value === null) {
    return undefined
  }

  const date = value instanceof Date ? new Date(value) : new Date(value)

  return Number.isNaN(date.getTime()) ? undefined : date
}

const isOthers = (period: RestrictionList): boolean =>
  period.restriction.some((restriction) => restriction.type === RestrictionType.Others)

/**
 * Whether a member list names the person: one of their member rows, or one person of a user group,
 * written `<member row>:<user id>` by the member picker.
 */
const listNames = (ids: string[] | undefined, subject: RestrictionSubject): boolean =>
  !!ids?.some((id) => subject.memberIds.has(id) || (!!subject.userId && id.endsWith(`:${subject.userId}`)))

const names = (restriction: Restriction, subject: RestrictionSubject): boolean => {
  switch (restriction.type) {
    case RestrictionType.Members:
      return listNames((restriction.config as RestrictionConfig['Members']).members, subject)

    case RestrictionType.Correctors:
      return listNames((restriction.config as RestrictionConfig['Correctors']).correctors, subject)

    case RestrictionType.Groups:
      return !!(restriction.config as RestrictionConfig['Groups']).groups?.some((id) => subject.groupIds.has(id))

    default:
      return false
  }
}

/**
 * Whether the period contains a restriction naming the person.
 * Restrictions within one period are combined with OR.
 */
const periodNames = (period: RestrictionList, subject: RestrictionSubject): boolean =>
  period.restriction.some((restriction) => names(restriction, subject))

const periodDates = (period: RestrictionList): ActivityDates => {
  const range = period.restriction.find((restriction) => restriction.type === RestrictionType.DateRange)?.config as
    | RestrictionConfig['DateRange']
    | undefined

  return {
    openAt: toDate(range?.start),
    closeAt: toDate(range?.end),
  }
}

const baseDates = (activity: { openAt?: Date | string | null; closeAt?: Date | string | null }): ActivityDates => ({
  openAt: toDate(activity.openAt),
  closeAt: toDate(activity.closeAt),
})

/**
 * Returns all date ranges accessible to the subject.
 *
 * - Without restrictions, or when restrictions are ignored, uses the activity dates.
 * - Returns all specific periods that name the subject.
 * - If no specific period names the subject, uses the "Others" period, if present.
 * - Returns an empty array when no period concerns the subject.
 */
export const activityDateRangesFor = (
  activity: {
    openAt?: Date | string | null
    closeAt?: Date | string | null
    ignoreRestrictions?: boolean | null
    restrictions?: RestrictionList[] | null
  },
  subject: RestrictionSubject
): ActivityDates[] => {
  const periods = Array.isArray(activity.restrictions) ? activity.restrictions : []

  if (activity.ignoreRestrictions || !periods.length) {
    return [baseDates(activity)]
  }

  const matchingPeriods = periods.filter((period) => !isOthers(period) && periodNames(period, subject))

  if (matchingPeriods.length) {
    return matchingPeriods.map(periodDates)
  }

  const othersPeriod = periods.find(isOthers)

  return othersPeriod ? [periodDates(othersPeriod)] : []
}

/**
 * Returns the most relevant date range for the subject.
 *
 * - First, returns a currently open range.
 * - Otherwise, returns the nearest valid future range.
 * - Returns null if no accessible range exists.
 *
 * This function keeps its original single-range return type for existing callers.
 */
export const activityDatesFor = (
  activity: {
    openAt?: Date | string | null
    closeAt?: Date | string | null
    ignoreRestrictions?: boolean | null
    restrictions?: RestrictionList[] | null
  },
  subject: RestrictionSubject
): ActivityDates | null => {
  const ranges = activityDateRangesFor(activity, subject)
  const now = Date.now()

  const getStart = (range: ActivityDates): number | undefined => range.openAt?.getTime()

  const getEnd = (range: ActivityDates): number | undefined => range.closeAt?.getTime()

  const isValidRange = (range: ActivityDates): boolean => {
    const start = getStart(range)
    const end = getEnd(range)

    return start === undefined || end === undefined || end >= start
  }

  const validRanges = ranges.filter(isValidRange)

  // 1. Currently open
  const currentRange = validRanges
    .filter((range) => {
      const start = getStart(range)
      const end = getEnd(range)

      return (start === undefined || start <= now) && (end === undefined || end >= now)
    })
    .sort((a, b) => (getStart(a) ?? -Infinity) - (getStart(b) ?? -Infinity))[0]

  if (currentRange) {
    return currentRange
  }

  // 2. closest next opening range
  const nextRange = validRanges
    .filter((range) => {
      const start = getStart(range)
      return start !== undefined && start > now
    })
    .sort((a, b) => getStart(a)! - getStart(b)!)[0]

  if (nextRange) {
    return nextRange
  }

  // 3. last opening range
  const lastRange = validRanges
    .filter((range) => {
      const end = getEnd(range)
      return end !== undefined && end < now
    })
    .sort((a, b) => (getStart(b) ?? -Infinity) - (getStart(a) ?? -Infinity))[0]

  return lastRange ?? null
}
