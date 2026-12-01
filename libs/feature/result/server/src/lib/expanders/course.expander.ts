import { ExpandContext, Expander } from '@cisstech/nestjs-expand'
import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { User, UserRoles } from '@platon/core/common'
import { IRequest } from '@platon/core/server'
import { CourseMemberRoles, CourseStatistic } from '@platon/feature/course/common'
import { ActivityEntity, CourseDTO, CourseMemberService, membershipsOf } from '@platon/feature/course/server'
import { PlayerActivityVariables } from '@platon/feature/player/common'
import { AnswerStates, isExerciseDone } from '@platon/feature/result/common'
import differenceInSeconds from 'date-fns/differenceInSeconds'
import { IsNull, Repository } from 'typeorm'
import { SessionEntity } from '../sessions/session.entity'

@Injectable()
@Expander(CourseDTO)
export class CourseExpander {
  constructor(
    private readonly courseMemberService: CourseMemberService,
    @InjectRepository(ActivityEntity)
    private readonly activityRepository: Repository<ActivityEntity>,
    @InjectRepository(SessionEntity)
    private readonly sessionRepository: Repository<SessionEntity>
  ) {}

  async statistic(context: ExpandContext<IRequest, CourseDTO>): Promise<CourseStatistic> {
    const { parent, request } = context
    const { user } = request
    const [members, sessions, activities] = await Promise.all([
      this.courseMemberService.findViewsByCourseIds([parent.id]),
      this.sessionRepository.find({
        where: {
          parentId: IsNull(),
          activity: { courseId: parent.id },
          userId: user.id,
        },
        relations: { activity: true },
      }),
      this.activitiesOf(parent.id, user),
    ])

    let timeSpent = 0
    let progressionSum = 0

    sessions.forEach((session: SessionEntity<PlayerActivityVariables>) => {
      const { lastGradedAt, startedAt } = session
      if (lastGradedAt && startedAt) {
        timeSpent += differenceInSeconds(lastGradedAt, startedAt)
      }

      const { navigation } = session.variables
      if (navigation?.exercises) {
        const { exercises } = navigation
        const graded = exercises.filter((e) => isExerciseDone(e.state)).length
        const started = exercises.filter((e) => e.state !== AnswerStates.NOT_STARTED).length
        progressionSum += (100 * graded + 10 * (started - graded)) / exercises.length
      }
    })

    return {
      studentCount: members.filter((member) => member.role === 'student').length,
      teacherCount: members.filter((member) => member.role === 'teacher').length,
      progression: Math.round(progressionSum ? progressionSum / activities.length : 0),
      activityCount: activities.length,
      challengeCount: activities.filter((activity) => activity.isChallenge).length,
      timeSpent,
    }
  }

  /** Who manages the course counts every activity of it; anyone else, those open to them.
   * The activity is open if the user is mentioned in the group restriction or there is another user restriction on the activity.
   */
  private async activitiesOf(courseId: string, user: User): Promise<ActivityEntity[]> {
    const activities = await this.activityRepository
      .createQueryBuilder('activity')
      .select([
        'activity.id',
        'activity.courseId',
        'activity.creatorId',
        'activity.isChallenge',
        'activity.restrictions',
      ])
      .where('activity.course_id = :courseId', { courseId })
      .getMany()

    if (user.role === UserRoles.admin) {
      return activities
    }

    // Conserve le comportement historique : les enseignants du cours
    // comptent toutes les activités.
    const teacherCount = await this.activityRepository
      .createQueryBuilder('activity')
      .select('activity.id')
      .where('activity.course_id = :courseId', { courseId })
      .andWhere(
        `EXISTS (
          SELECT 1
          FROM (${membershipsOf(':userId')}) memberships
          WHERE memberships.course_id = activity.course_id
            AND memberships.role = :teacher
        )`,
        {
          userId: user.id,
          teacher: CourseMemberRoles.teacher,
        }
      )
      .getCount()

    if (teacherCount > 0) {
      return activities
    }

    const subject = await this.courseMemberService.restrictionSubject(courseId, user.id)

    return activities.filter(
      (activity) => activity.creatorId === user.id || this.isActivityAllowedByRestrictions(activity, subject)
    )
  }

  private isActivityAllowedByRestrictions(
    activity: ActivityEntity,
    subject: Awaited<ReturnType<CourseMemberService['restrictionSubject']>>
  ): boolean {
    const periods = Array.isArray(activity.restrictions) ? activity.restrictions : []
    // no group or user restriction
    if (periods.length === 0) {
      return true
    }

    const isOthersPeriod = (period: (typeof periods)[number]) =>
      period.restriction.some((restriction) => restriction.type === 'Others')

    const matchesRestriction = (restriction: (typeof periods)[number]['restriction'][number]): boolean => {
      switch (restriction.type) {
        case 'Members': {
          const config = restriction.config as {
            members?: string[]
          }
          return !!config.members?.some((id) => subject.memberIds.has(id) || id.endsWith(`:${subject.userId}`))
        }
        case 'Groups': {
          const config = restriction.config as { groups?: string[] }
          return !!config.groups?.some((id) => subject.groupIds.has(id))
        }
        default:
          return false
      }
    }
    // period that are a specific group and not other user
    const specificPeriods = periods.filter((period) => !isOthersPeriod(period))
    const matchesSpecificPeriod = specificPeriods.some((period) => period.restriction.some(matchesRestriction))
    if (matchesSpecificPeriod) {
      return true
    }
    // there is an group for other user
    return periods.some(isOthersPeriod)
  }
}
