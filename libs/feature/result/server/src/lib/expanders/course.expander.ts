import { ExpandContext, Expander } from '@cisstech/nestjs-expand'
import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { IRequest } from '@platon/core/server'
import { CourseStatistic } from '@platon/feature/course/common'
import { ActivityService, CourseDTO, CourseMemberService } from '@platon/feature/course/server'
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
    private readonly activityService: ActivityService,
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
      this.activityService.listedTo(parent.id, user),
    ])
    // The statistics cover what the course lists to the user, as the activity count does.
    const listed = new Set(activities.map((activity) => activity.id))

    let timeSpent = 0
    let progressionSum = 0

    sessions
      .filter((session) => session.activityId && listed.has(session.activityId))
      .forEach((session: SessionEntity<PlayerActivityVariables>) => {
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
}
