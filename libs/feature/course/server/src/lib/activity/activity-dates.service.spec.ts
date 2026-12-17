import { Test, TestingModule } from '@nestjs/testing'
import { CLS_REQ } from 'nestjs-cls'
import { makeUser } from '@platon/core/testing/common'
import { calculateActivityOpenState, RestrictionList, RestrictionSubject } from '@platon/feature/course/common'
import { ActivityDatesService } from './activity-dates.service'
import { CourseMemberService } from '../course-member/course-member.service'
import { ActivityEntity } from './activity.entity'

const makeActivity = (overrides: Partial<ActivityEntity> = {}): ActivityEntity =>
  ({
    id: 'activity-1',
    courseId: 'course-1',
    ignoreRestrictions: false,
    restrictions: null,
    openAt: new Date('2026-01-01T00:00:00.000Z'),
    closeAt: new Date('2026-12-31T23:59:59.999Z'),
    ...overrides,
  } as unknown as ActivityEntity)

const subject = (memberIds: string[] = [], groupIds: string[] = []): RestrictionSubject => ({
  userId: 'user-1',
  memberIds: new Set(memberIds),
  groupIds: new Set(groupIds),
})

const period = (...restrictions: RestrictionList['restriction']): RestrictionList => ({
  restriction: restrictions,
})

/** A period that names the member row `member-1`, between the given dates. */
const memberPeriod = (start?: Date, end?: Date): RestrictionList =>
  period({ type: 'Members', config: { members: ['member-1'] } }, { type: 'DateRange', config: { start, end } })

const NOW = new Date('2026-01-15T12:00:00.000Z')
const START = new Date('2026-01-23T08:00:00.000Z')
const END = new Date('2026-06-23T18:00:00.000Z')

describe('ActivityDatesService', () => {
  let service: ActivityDatesService
  let memberService: jest.Mocked<Pick<CourseMemberService, 'restrictionSubject'>>

  const user = makeUser()

  beforeEach(async () => {
    jest.useFakeTimers()
    jest.setSystemTime(NOW)

    memberService = {
      restrictionSubject: jest.fn().mockResolvedValue(subject()),
    }

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ActivityDatesService,
        { provide: CLS_REQ, useValue: { user } },
        { provide: CourseMemberService, useValue: memberService },
      ],
    }).compile()

    service = module.get(ActivityDatesService)
  })

  afterEach(() => {
    jest.useRealTimers()
  })

  describe('reopenOrCloseAllRestrictions()', () => {
    it('leaves null restrictions alone', async () => {
      const activity = makeActivity({ restrictions: null })

      await service.reopenOrCloseAllRestrictions(activity, false)

      expect(activity.restrictions).toBeNull()
    })

    it('leaves an empty restriction list alone', async () => {
      const activity = makeActivity({ restrictions: [] })

      await service.reopenOrCloseAllRestrictions(activity, false)

      expect(activity.restrictions).toHaveLength(0)
    })

    describe('when closing', () => {
      it('ends every date range now', async () => {
        const config: { start: Date; end: Date | undefined } = {
          start: new Date('2026-01-01T00:00:00.000Z'),
          end: undefined,
        }
        const activity = makeActivity({ restrictions: [period({ type: 'DateRange', config })] })

        await service.reopenOrCloseAllRestrictions(activity, false)

        expect(config.end).toEqual(NOW)
      })

      it('keeps a start in the past', async () => {
        const pastStart = new Date('2025-01-01T00:00:00.000Z')
        const config = { start: pastStart, end: undefined }
        const activity = makeActivity({ restrictions: [period({ type: 'DateRange', config })] })

        await service.reopenOrCloseAllRestrictions(activity, false)

        expect(config.start).toEqual(pastStart)
      })

      it('clears a start still to come', async () => {
        const config = { start: new Date('2099-01-01T00:00:00.000Z'), end: undefined }
        const activity = makeActivity({ restrictions: [period({ type: 'DateRange', config })] })

        await service.reopenOrCloseAllRestrictions(activity, false)

        expect(config.start).toBeUndefined()
      })

      it('leaves the other restrictions alone', async () => {
        const membersConfig = { members: ['m1'] }
        const activity = makeActivity({ restrictions: [period({ type: 'Members', config: membersConfig })] })

        await service.reopenOrCloseAllRestrictions(activity, false)

        expect(membersConfig).toEqual({ members: ['m1'] })
      })
    })

    describe('when reopening', () => {
      it('clears the end of every date range', async () => {
        const config = { start: START, end: END }
        const activity = makeActivity({
          restrictions: [period({ type: 'DateRange', config }, { type: 'Others', config: { enabled: true } })],
        })

        await service.reopenOrCloseAllRestrictions(activity, true)

        expect(config.end).toBeUndefined()
      })

      it('adds no Others period when one exists', async () => {
        const activity = makeActivity({ restrictions: [period({ type: 'Others', config: { enabled: true } })] })

        await service.reopenOrCloseAllRestrictions(activity, true)

        expect(activity.restrictions).toHaveLength(1)
      })

      it('adds an Others period without dates when none exists', async () => {
        const activity = makeActivity({ restrictions: [period({ type: 'Members', config: { members: ['m1'] } })] })

        await service.reopenOrCloseAllRestrictions(activity, true)

        expect(activity.restrictions?.[1]).toEqual(
          period(
            { type: 'DateRange', config: { start: undefined, end: undefined } },
            { type: 'Others', config: { enabled: true } }
          )
        )
      })
    })
  })

  describe('updateActivitiesDates()', () => {
    it('keeps the own dates of an activity whose restrictions are ignored, without reading memberships', async () => {
      const activity = makeActivity({ ignoreRestrictions: true, restrictions: [memberPeriod(START, END)] })

      await service.updateActivitiesDates([activity])

      expect(activity.openAt).toEqual(new Date('2026-01-01T00:00:00.000Z'))
      expect(activity.closeAt).toEqual(new Date('2026-12-31T23:59:59.999Z'))
      expect(memberService.restrictionSubject).not.toHaveBeenCalled()
    })

    it('keeps the own dates of an activity without restrictions', async () => {
      const activity = makeActivity({ restrictions: [] })

      await service.updateActivitiesDates([activity])

      expect(activity.openAt).toEqual(new Date('2026-01-01T00:00:00.000Z'))
      expect(activity.closeAt).toEqual(new Date('2026-12-31T23:59:59.999Z'))
    })

    it('sets the dates of the period that names the person of the request', async () => {
      memberService.restrictionSubject.mockResolvedValue(subject(['member-1']))
      const activity = makeActivity({ restrictions: [memberPeriod(START, END)] })

      await service.updateActivitiesDates([activity])

      expect(memberService.restrictionSubject).toHaveBeenCalledWith('course-1', user.id)
      expect(activity.openAt).toEqual(START)
      expect(activity.closeAt).toEqual(END)
    })

    it('sets the dates of the period that ended last once all have ended', async () => {
      memberService.restrictionSubject.mockResolvedValue(subject(['member-1']))
      const lastEnd = new Date('2026-01-14T00:00:00.000Z')
      const activity = makeActivity({
        restrictions: [
          memberPeriod(new Date('2026-01-05T00:00:00.000Z'), new Date('2026-01-10T00:00:00.000Z')),
          memberPeriod(new Date('2026-01-01T00:00:00.000Z'), lastEnd),
        ],
      })

      await service.updateActivitiesDates([activity])

      expect(activity.openAt).toEqual(new Date('2026-01-01T00:00:00.000Z'))
      expect(activity.closeAt).toEqual(lastEnd)
      expect(calculateActivityOpenState(activity)).toBe('closed')
    })

    it('closes, without dates, an activity whose periods leave the person out', async () => {
      memberService.restrictionSubject.mockResolvedValue(subject(['member-99']))
      const activity = makeActivity({ restrictions: [memberPeriod(START, END)] })

      await service.updateActivitiesDates([activity])

      expect(calculateActivityOpenState(activity)).toBe('closed')
      expect(JSON.parse(JSON.stringify({ openAt: activity.openAt, closeAt: activity.closeAt }))).toEqual({
        openAt: null,
        closeAt: null,
      })
    })

    it('opens without dates an Others period without a date range, for a request without a user', async () => {
      const anonymous = new ActivityDatesService({} as never, memberService as never)
      const activity = makeActivity({ restrictions: [period({ type: 'Others', config: { enabled: true } })] })

      await anonymous.updateActivitiesDates([activity])

      expect(activity.openAt).toBeUndefined()
      expect(activity.closeAt).toBeUndefined()
      expect(memberService.restrictionSubject).not.toHaveBeenCalled()
    })

    it('reads memberships once per course, and not for an activity without periods', async () => {
      await service.updateActivitiesDates([
        makeActivity({ restrictions: [memberPeriod()] }),
        makeActivity({ restrictions: [memberPeriod()] }),
        makeActivity({ restrictions: [] }),
        makeActivity({ courseId: 'course-2', restrictions: null }),
      ])

      expect(memberService.restrictionSubject).toHaveBeenCalledTimes(1)
    })
  })

  describe('isActivityOpenForUser()', () => {
    it('is true for an activity without restrictions open by its own dates', async () => {
      await expect(service.isActivityOpenForUser(makeActivity())).resolves.toBe(true)
    })

    it('is false for an activity whose restrictions are ignored and whose own dates are to come', async () => {
      const activity = makeActivity({ ignoreRestrictions: true, openAt: START, closeAt: END })

      await expect(service.isActivityOpenForUser(activity)).resolves.toBe(false)
      expect(memberService.restrictionSubject).not.toHaveBeenCalled()
    })

    it('is true when one of the periods that name the person is open now', async () => {
      memberService.restrictionSubject.mockResolvedValue(subject(['member-1']))
      const activity = makeActivity({
        restrictions: [
          memberPeriod(new Date('2025-12-01T00:00:00.000Z'), new Date('2025-12-31T00:00:00.000Z')),
          memberPeriod(new Date('2026-01-10T00:00:00.000Z'), new Date('2026-01-20T00:00:00.000Z')),
        ],
      })

      await expect(service.isActivityOpenForUser(activity)).resolves.toBe(true)
    })

    it('is false when the period that names the person is to come', async () => {
      memberService.restrictionSubject.mockResolvedValue(subject(['member-1']))
      const activity = makeActivity({ restrictions: [memberPeriod(START, END)] })

      await expect(service.isActivityOpenForUser(activity)).resolves.toBe(false)
    })

    it('is false when no period concerns the person', async () => {
      memberService.restrictionSubject.mockResolvedValue(subject(['member-99']))
      const activity = makeActivity({ restrictions: [memberPeriod()] })

      await expect(service.isActivityOpenForUser(activity)).resolves.toBe(false)
    })
  })
})
