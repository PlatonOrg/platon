import { Inject, Injectable } from '@nestjs/common'
import { IRequest } from '@platon/core/server'
import {
  Activity,
  activityDatesFor,
  calculateActivityOpenState,
  RestrictionConfig,
  RestrictionSubject,
} from '@platon/feature/course/common'
import { CLS_REQ } from 'nestjs-cls'
import { CourseMemberService } from '../course-member/course-member.service'
import { ActivityEntity } from './activity.entity'

/**
 * The dates of an activity whose periods leave the person out: invalid dates, which
 * `calculateActivityOpenState` reads as closed and which serialize as `null`.
 */
const NO_ACCESS = { openAt: new Date(Number.NaN), closeAt: new Date(Number.NaN) }

/** The subject of a request without a user, or of an activity without periods: named by none. */
const NO_SUBJECT: RestrictionSubject = {
  userId: '',
  memberIds: new Set(),
  groupIds: new Set(),
}

/** The dates of activities for the person of the request, chosen by `activityDatesFor`. */
@Injectable()
export class ActivityDatesService {
  constructor(
    @Inject(CLS_REQ)
    private readonly request: IRequest,
    private readonly courseMemberService: CourseMemberService
  ) {}

  /**
   * Whether the activity is open now for the person of the request: its own dates when its
   * restrictions are ignored or absent, else the dates of the period that concerns them.
   */
  async isActivityOpenForUser(activity: ActivityEntity): Promise<boolean> {
    const dates = activityDatesFor(activity, await this.subjectOf(activity))
    return !!dates && calculateActivityOpenState(dates) === 'opened'
  }

  /**
   * Sets on each activity the dates of the person of the request, without saving them. An activity
   * whose restrictions are ignored keeps its own dates; one whose periods leave the person out gets
   * `NO_ACCESS`.
   */
  async updateActivitiesDates(activities: ActivityEntity[]): Promise<void> {
    // One membership read per course, shared by the activities of that course.
    const subjects = new Map<string, Promise<RestrictionSubject>>()

    for (const activity of activities) {
      if (activity.ignoreRestrictions) {
        continue
      }

      const dates = activityDatesFor(activity, await this.subjectOf(activity, subjects)) ?? NO_ACCESS
      activity.openAt = dates.openAt
      activity.closeAt = dates.closeAt
    }
  }

  /** What the restrictions of the activity need to know of the person of the request. */
  private subjectOf(
    activity: ActivityEntity,
    cache = new Map<string, Promise<RestrictionSubject>>()
  ): Promise<RestrictionSubject> {
    const userId = this.request?.user?.id
    if (
      !userId ||
      activity.ignoreRestrictions ||
      !Array.isArray(activity.restrictions) ||
      !activity.restrictions.length
    ) {
      return Promise.resolve(NO_SUBJECT)
    }

    let subject = cache.get(activity.courseId)
    if (!subject) {
      subject = this.courseMemberService.restrictionSubject(activity.courseId, userId)
      cache.set(activity.courseId, subject)
    }
    return subject
  }

  /**
   * Reopens every date range of the activity (no end), or closes them now. A start still to come is
   * cleared when closing, so the range stays valid.
   */
  async reopenOrCloseAllRestrictions(activity: Activity, isOpen: boolean): Promise<void> {
    if (!activity.restrictions?.length) {
      return
    }

    activity.restrictions.forEach((restrictionList) => {
      restrictionList.restriction.forEach((restriction) => {
        if (restriction.type === 'DateRange') {
          const config = restriction.config as RestrictionConfig['DateRange']

          if (isOpen) {
            config.end = undefined
          } else {
            config.end = new Date()

            if (config.start && new Date(config.start).getTime() > config.end.getTime()) {
              config.start = undefined
            }
          }
        }
      })
    })

    // Reopened without an Others period, the activity would stay closed to everyone not named.
    if (isOpen) {
      const hasAccessiblePeriod = activity.restrictions.some((restrictionList) =>
        restrictionList.restriction.some((restriction) => restriction.type === 'Others')
      )

      if (!hasAccessiblePeriod) {
        this.addDefaultOthersPeriod(activity)
      }
    }
  }

  /** Adds an Others period without dates, which opens the activity to everyone not named. */
  private addDefaultOthersPeriod(activity: Activity): void {
    if (activity?.restrictions) {
      activity.restrictions.push({
        restriction: [
          {
            type: 'DateRange',
            config: {
              start: undefined,
              end: undefined,
            },
          },
          {
            type: 'Others',
            config: {
              enabled: true,
            },
          },
        ],
      })
    }
  }
}
