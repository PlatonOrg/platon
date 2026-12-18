import { randomInt } from 'crypto'
import { Inject, Injectable, Logger } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { ForbiddenResponse, NotFoundResponse, User } from '@platon/core/common'
import { DatabaseService, EventService, IRequest, buildSelectQuery } from '@platon/core/server'
import { ActivitySettings, ActivityVariables, PLSourceFile, normalizeExerciseGroups } from '@platon/feature/compiler'
import {
  ActivityFilters,
  ActivityReloadPreview,
  CreateActivity,
  ReloadActivity,
  RestrictionList,
  UpdateActivity,
  calculateActivityOpenState,
} from '@platon/feature/course/common'
import { ResourceEntity, ResourceFileService, ResourceService } from '@platon/feature/resource/server'
import { isUUID } from 'class-validator'
import { CLS_REQ } from 'nestjs-cls'
import { Brackets, In, Repository, SelectQueryBuilder } from 'typeorm'
import { QueryDeepPartialEntity } from 'typeorm/query-builder/QueryPartialEntity'
import { Optional } from 'typescript-optional'
import { ActivityMemberService } from '../activity-member/activity-member.service'
import { ActivityMemberView } from '../activity-member/activity-member.view'
import { CourseNotificationService } from '../course-notification/course-notification.service'
import { ActivityEntity } from './activity.entity'
import { HIDDEN_ACTIVITY } from './activity.sql'
import {
  ON_CLOSE_ACTIVITY_EVENT,
  ON_RELOAD_ACTIVITY_EVENT,
  ON_REOPEN_ACTIVITY_EVENT,
  OnCloseActivityEventPayload,
  OnReloadActivityEventPayload,
  OnReopenActivityEventPayload,
} from './activity.event'
import { CourseGroupMemberEntity } from '../course-group-member/course-group-member.entity'
import { CourseGroupEntity } from '../course-group/course-group.entity'
import { ActivityGroupEntity } from '../activity-group/activity-group.entity'
import { ActivityGroupService } from '../activity-group/activity-group.service'
import { CourseMemberService } from '../course-member/course-member.service'
import { ActivityDatesService } from './activity-dates.service'
import { diffActivityExercises, planActivityReload } from './activity-reload'
import { changedExerciseVariables, exerciseReloadRisks } from './exercise-merge'

type ActivityGuard = (activity: ActivityEntity) => void | Promise<void>

/** The columns of an activity the service writes after its creation (`color_hue` is nullable). */
type ActivityColumns = Partial<
  Pick<
    ActivityEntity,
    'openAt' | 'closeAt' | 'hidden' | 'ignoreRestrictions' | 'code' | 'graded' | 'restrictions' | 'source'
  >
> & { colorHue?: number | null }

/** `fields` without the ones left undefined: a body that leaves a field out does not change it. */
function definedFields<T extends object>(fields: T): Partial<T> {
  return Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined)) as Partial<T>
}

const ACCESS_CODE_CHARSET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'
const ACCESS_CODE_LENGTH = 6

function generateAccessCode(): string {
  let code = ''
  for (let i = 0; i < ACCESS_CODE_LENGTH; i++) {
    code += ACCESS_CODE_CHARSET[randomInt(ACCESS_CODE_CHARSET.length)]
  }
  return code
}

@Injectable()
export class ActivityService {
  private readonly logger = new Logger(ActivityService.name)

  constructor(
    @Inject(CLS_REQ)
    private readonly request: IRequest,
    private readonly fileService: ResourceFileService,
    private readonly eventService: EventService,
    private readonly databaseService: DatabaseService,
    private readonly notificationService: CourseNotificationService,
    private readonly activityMemberService: ActivityMemberService,
    private readonly courseMemberService: CourseMemberService,
    private readonly activityDatesService: ActivityDatesService,
    @InjectRepository(ActivityEntity)
    private readonly repository: Repository<ActivityEntity>,
    @InjectRepository(ResourceEntity)
    private readonly resourceRepository: Repository<ResourceEntity>,
    @InjectRepository(ActivityGroupEntity)
    private readonly activityGroupRepository: Repository<ActivityGroupEntity>,
    @InjectRepository(CourseGroupMemberEntity)
    private readonly courseGroupMemberRepository: Repository<CourseGroupMemberEntity>,
    private readonly activityGroupService: ActivityGroupService,
    private readonly resourceService: ResourceService
  ) {}

  private async canSeeHidden(courseId: string, user?: User): Promise<boolean> {
    return !!user && (await this.courseMemberService.hasWritePermission(courseId, user))
  }

  /**
   * Who may change an activity: its creator, whatever their role in the course, and who may change
   * its course. `courseRights` shares the course part between the activities of one list.
   */
  async hasWritePermission(
    activity: Pick<ActivityEntity, 'courseId' | 'creatorId'>,
    user?: User,
    courseRights = new Map<string, Promise<boolean>>()
  ): Promise<boolean> {
    if (!user) return false
    if (activity.creatorId === user.id) return true

    let right = courseRights.get(activity.courseId)
    if (!right) {
      right = this.courseMemberService.hasWritePermission(activity.courseId, user)
      courseRights.set(activity.courseId, right)
    }
    return right
  }

  /** Whether the activity or its section is hidden; false for an unknown id. */
  async isHidden(activityId: string): Promise<boolean> {
    const count = await this.repository
      .createQueryBuilder('activity')
      .leftJoin('activity.section', 'section')
      .where('activity.id = :id', { id: activityId })
      .andWhere(HIDDEN_ACTIVITY)
      .getCount()
    return count > 0
  }

  /** Keeps the activities that are not hidden, nor their section, and those the user created. */
  private applyVisibility(qb: SelectQueryBuilder<ActivityEntity>, userId: string): void {
    qb.leftJoin('activity.section', 'section').andWhere(
      `(NOT ${HIDDEN_ACTIVITY} OR activity.creator_id = :creatorId)`,
      {
        creatorId: userId,
      }
    )
  }

  async search(courseId: string, filters?: ActivityFilters): Promise<[ActivityEntity[], number]> {
    const user = this.request.user
    if (!user) {
      throw new ForbiddenResponse('Authentication required')
    }

    const qb = await this.listQuery(courseId, user)

    if (filters?.sectionId) {
      qb.andWhere(`section_id = :sectionId`, { sectionId: filters.sectionId })
    }

    if (filters?.challenge != null) {
      qb.andWhere(`is_challenge = :isChallenge`, { isChallenge: !!filters.challenge })
    }

    qb.orderBy('activity.createdAt')

    const [entities, count] = await qb.getManyAndCount()

    await this.updateActivitiesDates(entities)
    await this.addVirtualColumns(...entities)

    return [entities, count]
  }

  /**
   * The activities `search` lists to `user` in a course, without their dates or virtual columns:
   * what the statistics of the course count.
   */
  async listedTo(courseId: string, user: User): Promise<Pick<ActivityEntity, 'id' | 'isChallenge'>[]> {
    const qb = await this.listQuery(courseId, user)
    return qb.select(['activity.id', 'activity.isChallenge']).getMany()
  }

  /**
   * The activities of a course listed to `user`: all of them for who may change the course; for
   * anyone else, those they are a member of, out of the hidden ones and hidden sections, unless they
   * created them.
   */
  private async listQuery(courseId: string, user: User): Promise<SelectQueryBuilder<ActivityEntity>> {
    const canSeeHidden = await this.canSeeHidden(courseId, user)
    const qb = this.createQueryBuilder(courseId, user, canSeeHidden)
    if (!canSeeHidden) this.applyVisibility(qb, user.id)
    return qb
  }

  async findByIdForUser(id: string, user: User): Promise<ActivityEntity> {
    const qb = buildSelectQuery(this.repository.createQueryBuilder('activity'), (qb) =>
      qb.where('activity.id = :id', { id })
    )

    const activity = await qb.getOne()
    if (!activity) {
      throw new NotFoundResponse(`Activity ${id} not found.`)
    }

    if (!(await this.hasWritePermission(activity, user))) {
      if (await this.isHidden(id)) throw new NotFoundResponse(`Activity ${id} not found.`)
      const [isInGroup, isMember, numGroups] = await Promise.all([
        this.activityGroupService.isUserInActivityGroup(id, user.id),
        this.activityMemberService.isMember(id, user.id),
        this.activityGroupService.numberOfGroups(id),
      ])
      if (!(isInGroup || (isMember && numGroups === 0))) {
        throw new ForbiddenResponse(`You are not a member of this activity`)
      }
    }

    await this.updateActivitiesDates([activity])
    await this.addVirtualColumns(activity)

    return activity
  }

  /** @internal Unsafe: checks neither visibility nor write permission. */
  async findByActivityId(activityId: string): Promise<Optional<ActivityEntity>> {
    const qb = this.repository.createQueryBuilder('activity')
    qb.andWhere(`activity.id = :id`, { id: activityId })

    const activity = await qb.getOne()
    if (activity) {
      await this.updateActivitiesDates([activity])
      await this.addVirtualColumns(activity)
    }
    return Optional.ofNullable(activity)
  }

  /**
   * @internal Unsafe: checks neither visibility nor write permission.
   * What identifies an activity and who may change it, with its title, without its source nor any side effect.
   */
  async findHeader(
    activityId: string
  ): Promise<Optional<Pick<ActivityEntity, 'id' | 'courseId' | 'creatorId'> & { title: string }>> {
    const row = await this.repository
      .createQueryBuilder('activity')
      .select('activity.id', 'id')
      .addSelect('activity.course_id', 'courseId')
      .addSelect('activity.creator_id', 'creatorId')
      .addSelect(`COALESCE(activity.source->'variables'->>'title', '')`, 'title')
      .where('activity.id = :id', { id: activityId })
      .getRawOne<{ id: string; courseId: string; creatorId: string; title: string }>()
    return Optional.ofNullable(row)
  }

  /** @internal Unsafe: checks neither visibility nor write permission. */
  async findActivitiesByCourseId(courseId: string): Promise<Optional<ActivityEntity[]>> {
    //without using createQueryBuilder because we need to use the member view and it's not implemented on discord yet.
    const activities = await this.repository.find({
      where: {
        courseId,
      },
    })
    if (activities.length === 0) {
      return Optional.empty()
    }
    return Optional.of(activities)
  }

  async findByCourseId(courseId: string, activityId: string, user?: User): Promise<Optional<ActivityEntity>> {
    if (!user) {
      throw new ForbiddenResponse('Authentication required')
    }

    const canSeeHidden = await this.canSeeHidden(courseId, user)
    const qb = this.createQueryBuilder(courseId, user, canSeeHidden)
    qb.andWhere(`activity.id = :id`, { id: activityId })

    if (!canSeeHidden) this.applyVisibility(qb, user.id)

    const activity = await qb.getOne()
    if (!activity) {
      return Optional.empty()
    }

    await this.updateActivitiesDates([activity])

    await this.addVirtualColumns(activity)

    return Optional.of(activity)
  }

  async create(activity: Partial<ActivityEntity>): Promise<ActivityEntity> {
    const order =
      ((await this.repository.maximum('order', { courseId: activity.courseId, sectionId: activity.sectionId })) ?? 0) +
      1
    const result = await this.repository.save({ ...activity, order })
    await this.addVirtualColumns(result)
    return result
  }

  async createActivities(activities: Partial<ActivityEntity>[]): Promise<ActivityEntity[]> {
    if (activities.length === 0) {
      return []
    }

    const maxOrder =
      (await this.repository.maximum('order', {
        courseId: activities[0].courseId,
        sectionId: activities[0].sectionId,
      })) ?? 0
    const activitiesWithOrder = activities.map((activity, index) => ({ ...activity, order: maxOrder + index + 1 }))
    const result = await this.repository.save(activitiesWithOrder)
    await this.addVirtualColumns(...result)
    return result
  }

  /**
   * Gives the activities of a course their place, in the order of `ids`. An id of another course, or
   * that is no id at all, is left out; the others take the places that follow.
   */
  async updateActivitesOrder(courseId: string, ids: string[]): Promise<void> {
    const candidates = (Array.isArray(ids) ? ids : []).filter((id) => typeof id === 'string' && isUUID(id))
    if (!candidates.length) return
    await this.repository.manager.transaction(async (manager) => {
      const own = await manager.find(ActivityEntity, { where: { courseId, id: In(candidates) }, select: { id: true } })
      const owned = new Set(own.map(({ id }) => id))
      const ordered = candidates.filter((id) => owned.has(id))
      for (const [order, id] of ordered.entries()) {
        await manager.update(ActivityEntity, { id, courseId }, { order })
      }
    })
  }

  /**
   * Changes the fields of `UpdateActivity` that `input` holds, and nothing else: the validation pipe
   * keeps the fields its DTO does not declare, such as another course's `sectionId`.
   */
  async update(
    courseId: string,
    activityId: string,
    input: UpdateActivity,
    guard?: ActivityGuard
  ): Promise<ActivityEntity> {
    const { openAt, closeAt, colorHue, hidden, ignoreRestrictions, code, graded, activitySettings } = input
    return this.write(
      courseId,
      activityId,
      { openAt, closeAt, colorHue, hidden, ignoreRestrictions, code, graded },
      activitySettings,
      guard
    )
  }

  /**
   * Writes the defined `columns` of an activity of the course, and `activitySettings` into its
   * source. Nothing is written when there is nothing to change.
   */
  private async write(
    courseId: string,
    activityId: string,
    columns: ActivityColumns,
    activitySettings: ActivitySettings | undefined,
    guard?: ActivityGuard
  ): Promise<ActivityEntity> {
    const activity = await this.repository.findOne({ where: { courseId, id: activityId } })
    if (!activity) {
      throw new NotFoundResponse(`CourseActivity not found: ${activityId}`)
    }

    if (guard) {
      await guard(activity)
    }

    const changes = definedFields(columns)
    if (activitySettings !== undefined) {
      activity.source.variables = { ...activity.source.variables, settings: activitySettings }
      changes.source = activity.source
    }

    if (Object.keys(changes).length > 0) {
      await this.repository.update({ id: activityId, courseId }, changes as QueryDeepPartialEntity<ActivityEntity>)
      Object.assign(activity, changes)
    }

    await this.addVirtualColumns(activity)
    return activity
  }

  async updateRestrictions(
    courseId: string,
    activityId: string,
    restrictions: RestrictionList[],
    guard?: ActivityGuard
  ): Promise<ActivityEntity> {
    return this.write(courseId, activityId, { restrictions }, undefined, guard)
  }

  async reload(
    courseId: string,
    activityId: string,
    input: ReloadActivity,
    guard?: ActivityGuard
  ): Promise<ActivityEntity> {
    let activity = await this.repository.findOne({
      where: {
        courseId,
        id: activityId,
      },
    })

    if (!activity) {
      throw new NotFoundResponse(`CourseActivity not found: ${activityId}`)
    }

    if (guard) {
      await guard(activity)
    }

    const activitySettings = activity.source.variables.settings as ActivitySettings
    const { source } = await this.fileService.compile({
      resourceId: activity.source.resource,
      version: input.version,
    })
    const next = source as PLSourceFile<ActivityVariables>
    const isPeer = activitySettings?.navigation?.mode === 'peer'
    // The students of a peer activity compare their answers with each other: their data cannot be split.
    const plan = isPeer
      ? planActivityReload(activity.source.variables, next.variables)
      : planActivityReload(activity.source.variables, next.variables, input.exerciseKeys, input.keepAnswersKeys)
    const hasChanges = plan.resetExerciseIds.length > 0 || plan.removedExerciseIds.length > 0
    const hasAdditions = diffActivityExercises(activity.source.variables, plan.variables).some(
      (diff) => diff.status === 'added'
    )

    activity.source = { ...next, variables: plan.variables }
    activity.source.variables.settings = activitySettings

    // The sessions of the students are updated before saving the activity:
    // if it fails, the activity keeps its previous version and the reload can be done again.
    await this.eventService.emitAsync<OnReloadActivityEventPayload>(ON_RELOAD_ACTIVITY_EVENT, {
      activity,
      changes:
        isPeer && (hasChanges || hasAdditions)
          ? undefined
          : {
              resetExerciseIds: plan.resetExerciseIds,
              removedExerciseIds: plan.removedExerciseIds,
              patchedExercises: plan.patchedExercises,
              mergeRule: input.mergeRule,
            },
    })

    activity = await this.repository.save(activity)

    await this.updateActivitiesDates([activity])
    await this.addVirtualColumns(activity)

    return activity
  }

  /**
   * Compares the activity with its last published version, without changing anything.
   */
  async reloadPreview(courseId: string, activityId: string, guard?: ActivityGuard): Promise<ActivityReloadPreview> {
    const activity = await this.repository.findOne({ where: { courseId, id: activityId } })
    if (!activity) {
      throw new NotFoundResponse(`CourseActivity not found: ${activityId}`)
    }
    if (guard) {
      await guard(activity)
    }

    const { source } = await this.fileService.compile({ resourceId: activity.source.resource })
    // The state of the navigation is not reliable: only the answers tell who really answered.
    const started: { id: string; count: number }[] = await this.repository.manager.query(
      `SELECT exercise->>'id' AS id, COUNT(*)::int AS count
       FROM "Sessions" session, jsonb_array_elements(session.variables->'navigation'->'exercises') exercise
       WHERE session.activity_id = $1 AND session.parent_id IS NULL
         AND EXISTS (SELECT 1 FROM "Answers" answer WHERE answer.session_id = (exercise->>'sessionId')::uuid)
       GROUP BY 1`,
      [activityId]
    )

    const settings = activity.source.variables.settings as ActivitySettings
    const diffs = diffActivityExercises(
      activity.source.variables,
      (source as PLSourceFile<ActivityVariables>).variables
    )
    // The title variable can be a default value inherited from a template: it does not identify the exercise.
    const resources = await this.resourceRepository.find({
      where: { id: In(diffs.map((diff) => (diff.next ?? diff.previous)?.resource as string)) },
    })
    return {
      fullReset: settings?.navigation?.mode === 'peer',
      exercises: diffs.map((diff) => {
        const exercise = diff.next ?? diff.previous
        return {
          key: diff.key,
          status: diff.status,
          title:
            resources.find((resource) => resource.id === exercise?.resource)?.name ??
            String(exercise?.source.variables['title'] ?? ''),
          startedCount: started.find((item) => item.id === diff.previous?.id)?.count ?? 0,
          changedVariables:
            diff.status === 'modified' && diff.previous && diff.next
              ? changedExerciseVariables(diff.previous.source.variables, diff.next.source.variables)
              : [],
          risks:
            diff.status === 'modified' && diff.previous && diff.next
              ? exerciseReloadRisks(diff.previous.source, diff.next.source)
              : [],
        }
      }),
    }
  }

  async close(courseId: string, activityId: string, guard?: ActivityGuard): Promise<ActivityEntity> {
    const activity = await this.repository.findOne({ where: { courseId, id: activityId } })
    if (!activity) {
      throw new NotFoundResponse(`CourseActivity not found: ${activityId}`)
    }
    if (guard) {
      await guard(activity)
    }

    this.notificationService.notifyActivityBeingClosed(activityId).catch((error) => {
      this.logger.error('Failed to send notification', error)
    })

    await this.activityDatesService.reopenOrCloseAllRestrictions(activity, false)
    this.eventService.emit<OnCloseActivityEventPayload>(ON_CLOSE_ACTIVITY_EVENT, { activityId })
    return this.write(courseId, activityId, { closeAt: new Date(), restrictions: activity.restrictions }, undefined)
  }

  async reopen(courseId: string, activityId: string, guard?: ActivityGuard): Promise<ActivityEntity> {
    const activity = await this.repository.findOne({ where: { courseId, id: activityId } })
    if (!activity) {
      throw new NotFoundResponse(`CourseActivity not found: ${activityId}`)
    }
    if (guard) {
      await guard(activity)
    }
    await this.activityDatesService.reopenOrCloseAllRestrictions(activity, true)
    this.eventService.emit<OnReopenActivityEventPayload>(ON_REOPEN_ACTIVITY_EVENT, { activityId })
    return this.write(courseId, activityId, { closeAt: null, restrictions: activity.restrictions }, undefined)
  }

  async regenerateCode(courseId: string, activityId: string, guard?: ActivityGuard): Promise<ActivityEntity> {
    const activity = await this.repository.findOne({ where: { courseId, id: activityId } })
    if (!activity) {
      throw new NotFoundResponse(`CourseActivity not found: ${activityId}`)
    }
    if (guard) {
      await guard(activity)
    }
    return this.write(courseId, activityId, { code: generateAccessCode() }, undefined)
  }

  async delete(courseId: string, activityId: string, guard?: ActivityGuard) {
    const activity = await this.repository.findOne({
      where: {
        courseId,
        id: activityId,
      },
    })

    if (!activity) {
      throw new NotFoundResponse(`CourseActivity not found: ${activityId}`)
    }

    if (guard) {
      await guard(activity)
    }

    return this.repository.remove(activity)
  }

  async withActivity(
    activityId: string,
    consumer: (activity?: ActivityEntity | null) => void | Promise<void>
  ): Promise<void> {
    const activity = await this.repository.findOne({
      where: {
        id: activityId,
      },
    })
    await consumer(activity)
  }

  /**
   * The activity `input` creates: its source compiled from the resource it names, and the fields of
   * `CreateActivity` a client may set. The route sets the course and the creator.
   */
  async fromInput(input: CreateActivity): Promise<ActivityEntity> {
    const activity = new ActivityEntity()

    const { resourceId, resourceVersion, sectionId, openAt, closeAt, isChallenge } = input

    try {
      if (typeof resourceId === 'string' && resourceId.length > 0) {
        const { source } = await this.fileService.compile({
          resourceId,
          version: resourceVersion,
        })
        activity.source = source as PLSourceFile<ActivityVariables>
      }
    } catch (error) {
      if (typeof resourceId === 'string' && resourceId.length > 0) {
        const activityFailure = await this.findByActivityId(resourceId)
        activityFailure.ifPresent((existingActivity) => {
          throw new NotFoundResponse(
            `Resource not found: ${existingActivity.title} version ${String(resourceVersion ?? '')}`
          )
        })

        const resource = await this.resourceService.findByIdOrCode(resourceId)
        resource.ifPresent((existingResource) => {
          throw new NotFoundResponse(`Cannot load the activity from resource: ${existingResource.name}`)
        })
      }
      throw error
    }

    Object.assign(activity, definedFields({ sectionId, openAt, closeAt, isChallenge }))
    return activity
  }

  private createQueryBuilder(courseId: string, user: User, canSeeAllActivities: boolean) {
    // Access follows the role in the course, never the platform role.
    const baseQuery = this.repository.createQueryBuilder('activity')

    if (canSeeAllActivities) {
      return baseQuery.where(`activity.course_id = :courseId`, { courseId })
    }

    return buildSelectQuery(
      baseQuery,
      (qb) => this.withMemberJoin(qb, user),
      (qb) => qb.where(`activity.course_id = :courseId`, { courseId }),
      (qb) => this.withMemberClause(qb, user)
    )
  }

  private async addVirtualColumns(...activities: ActivityEntity[]): Promise<void> {
    const resourceIdOfUntitleActivities = new Set(
      activities
        .filter((activity) => !(activity.source.variables.title as string)?.trim())
        .map((activity) => activity.source.resource as string)
    )

    const resources = resourceIdOfUntitleActivities.size
      ? await this.resourceRepository.find({
          where: {
            id: In(Array.from(resourceIdOfUntitleActivities)),
          },
        })
      : []

    const user = this.request.user
    const courseRights = new Map<string, Promise<boolean>>()
    const writePermissions = await Promise.all(
      activities.map((activity) => this.hasWritePermission(activity, user, courseRights))
    )

    activities.forEach((activity, index) => {
      const title = activity.source.variables.title as string
      const exerciseGroups = normalizeExerciseGroups(activity.source.variables.exerciseGroups)

      const hasWritePermission = writePermissions[index]

      Object.assign(activity, {
        state: calculateActivityOpenState(activity),
        title: title?.trim() || resources.find((resource) => resource.id === activity.source.resource)?.name,
        resourceId: activity.source.resource,
        exerciseCount: Object.keys(exerciseGroups).reduce(
          (acc, group) => acc + exerciseGroups[group].exercises.length,
          0
        ),
        permissions: {
          answer: true,
          update: hasWritePermission,
          viewStats: hasWritePermission,
          viewResource: hasWritePermission,
        },
        activitySettings: activity.source.variables.settings as ActivitySettings,
      } as Partial<ActivityEntity>)
    })

    await this.databaseService.resolveVirtualColumns(ActivityEntity, activities, this.request.user)
  }

  private withMemberJoin(qb: SelectQueryBuilder<ActivityEntity>, user: User | string) {
    const userId = typeof user === 'string' ? user : user.id
    return qb.leftJoin(ActivityMemberView, 'member', 'member.activity_id = activity.id AND member.id = :userId', {
      userId,
    })
  }

  /** Return all the group of the activity*/
  private createActivityGroupSubQuery(): SelectQueryBuilder<ActivityGroupEntity> {
    return this.activityGroupRepository
      .createQueryBuilder('activityGroup')
      .select('activityGroup.id')
      .where('activityGroup.activity_id = activity.id')
  }

  private withMemberClause(qb: SelectQueryBuilder<ActivityEntity>, user: User | string) {
    const userId = typeof user === 'string' ? user : user.id
    const userGroupsSubQuery = this.createUserGroupSubQuery() // users in groups
    const activityGroupsSubQuery = this.createActivityGroupSubQuery() // groups for the activity (a  group can have 0 users)
    return qb.andWhere(
      new Brackets((qb) => {
        qb.where('activity.creator_id = :userId', { userId })
          .orWhere(':userId IN (' + userGroupsSubQuery.getQuery() + ')', {
            userId,
          })
          .orWhere('member.id IS NOT NULL AND NOT EXISTS (' + activityGroupsSubQuery.getQuery() + ')')
      })
    )
  }

  private createUserGroupSubQuery(): SelectQueryBuilder<CourseGroupMemberEntity> {
    return this.courseGroupMemberRepository
      .createQueryBuilder('groupMembers')
      .select('groupMembers.user_id')
      .leftJoin(CourseGroupEntity, 'group', 'groupMembers.group_id = group.group_id')
      .leftJoin(ActivityGroupEntity, 'activityGroup', 'group.id = activityGroup.group_id')
      .where('activityGroup.id IS NOT NULL')
      .andWhere('activityGroup.activity_id = activity.id')
  }

  /** Sets on each activity the dates of the person of the request, from its restrictions. */
  async updateActivitiesDates(activities: ActivityEntity[]): Promise<void> {
    return this.activityDatesService.updateActivitiesDates(activities)
  }

  async getCourseColors(courseId: string): Promise<number[]> {
    const activities = await this.repository.find({
      where: { courseId },
    })

    const colorHues = activities
      .map((activity) => activity.colorHue)
      .filter((colorHue): colorHue is number => colorHue !== undefined && colorHue >= 0)

    const colorCount = new Map<number, number>()
    colorHues.forEach((color) => {
      colorCount.set(color, (colorCount.get(color) || 0) + 1)
    })

    return Array.from(colorCount.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([color]) => color)
  }
}
