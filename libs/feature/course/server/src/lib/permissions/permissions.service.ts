import { Injectable } from '@nestjs/common'
import { ForbiddenResponse, NotFoundResponse } from '@platon/core/common'
import { IRequest } from '@platon/core/server'
import { ActivityMemberService } from '../activity-member/activity-member.service'
import { ActivityEntity } from '../activity/activity.entity'
import { CourseMemberService } from '../course-member/course-member.service'
import { ActivityGroupService } from '../activity-group/activity-group.service'
import { ActivityService } from '../activity/activity.service'
import { CourseGroupEntity } from '../course-group/course-group.entity'
import { CourseGroupService } from '../course-group/course-group.service'
import { ActivityDatesService } from '../activity/activity-dates.service'

@Injectable()
export class CoursePermissionsService {
  constructor(
    private readonly courseMemberService: CourseMemberService,
    private readonly activityMemberService: ActivityMemberService,
    private readonly activityGroupService: ActivityGroupService,
    private readonly activityService: ActivityService,
    private readonly courseGroupService: CourseGroupService,
    private readonly activityDatesService: ActivityDatesService

  ) {}


  /** return the edition right on the course
   *
   * don't use req.user.role because the role can change for every course
   */
  async hasCourseWritePermission(courseId: string, req: IRequest): Promise<boolean> {
    if (!req.user) return false
    return this.courseMemberService.hasWritePermission(courseId, req.user)
  }

  async ensureCourseReadPermission(courseId: string, req: IRequest): Promise<void> {
    if (!req.user) {
      throw new ForbiddenResponse('Authentication required')
    }

    if (await this.courseMemberService.isMember(courseId, req.user.id)) {
      return
    }

    if (!(await this.hasCourseWritePermission(courseId, req))) {
      throw new ForbiddenResponse('You are not a member of this course')
    }
  }

  async ensureCourseWritePermission(courseId: string, req: IRequest): Promise<void> {
    if (!(await this.hasCourseWritePermission(courseId, req))) {
      throw new ForbiddenResponse('You cannot modify this course')
    }
  }

  /** A group of the course, read by its members; a group of another course is not found. */
  async ensureGroupReadPermission(courseId: string, groupId: string, req: IRequest): Promise<CourseGroupEntity> {
    await this.ensureCourseReadPermission(courseId, req)
    return this.groupOf(courseId, groupId)
  }

  /** A group of the course, written by who may change the course; a group of another course is not found. */
  async ensureGroupWritePermission(courseId: string, groupId: string, req: IRequest): Promise<CourseGroupEntity> {
    await this.ensureCourseWritePermission(courseId, req)
    return this.groupOf(courseId, groupId)
  }

  async ensureActivityReadPermission(activity: string | ActivityEntity, req: IRequest): Promise<void> {
    if (!req.user) {
      throw new ForbiddenResponse('Authentication required')
    }

    const activityEntity =
      typeof activity === 'string'
        ? (await this.activityService.findByActivityId(activity)).orElseThrow(
            () => new NotFoundResponse(`Activity not found.`)
          )
        : activity

    const hasWriteAccess = await this.courseMemberService.hasWritePermission(activityEntity.courseId, req.user)

    if (hasWriteAccess) {
      return // teacher or admin
    }

    if (await this.activityService.isHidden(activityEntity.id)) {
      throw new NotFoundResponse(`Activity not found.`) // hidden and user is a student
    }

    const [isInGroup, isMember, numGroups] = await Promise.all([
      this.activityGroupService.isUserInActivityGroup(activityEntity.id, req.user.id),
      this.activityMemberService.isMember(activityEntity.id, req.user.id),
      this.activityGroupService.numberOfGroups(activityEntity.id),
    ])

    if (!(isInGroup || (isMember && numGroups === 0))) {
      throw new ForbiddenResponse('You are not a member of this activity')
    }

    const isOpenForUser = await this.activityDatesService.isActivityOpenForUser(activityEntity, req.user)
    if (!isOpenForUser) {
      throw new ForbiddenResponse('This activity is not currently accessible')
    }
  }

  async ensureActivityWritePermission(activity: string | ActivityEntity, req: IRequest): Promise<void> {
    if (!req.user) {
      throw new ForbiddenResponse('Authentication required')
    }

    const activityEntity =
      typeof activity === 'string'
        ? (await this.activityService.findByActivityId(activity)).orElseThrow(
            () => new NotFoundResponse(`Activity not found.`)
          )
        : activity
    if (req.user && activityEntity.creatorId === req.user.id) return
    await this.ensureCourseWritePermission(activityEntity.courseId, req)
  }

  private async groupOf(courseId: string, groupId: string): Promise<CourseGroupEntity> {
    const group = await this.courseGroupService.findInCourse(courseId, groupId)
    if (!group) {
      throw new NotFoundResponse(`Group not found in this course: ${groupId}`)
    }
    return group
  }
}
