import { Test } from '@nestjs/testing'
import { getRepositoryToken } from '@nestjs/typeorm'
import { UserRoles } from '@platon/core/common'
import { DatabaseService, EventService, UserEntity, UserGroupEntity } from '@platon/core/server'
import { createTestDatabase, TestDatabase } from '@platon/core/testing/server'
import { ResourceEntity, ResourceFileService, ResourceService } from '@platon/feature/resource/server'
import { CLS_REQ } from 'nestjs-cls'
import { DataSource, Repository } from 'typeorm'
import { ActivityGroupEntity } from '../activity-group/activity-group.entity'
import { ActivityGroupService } from '../activity-group/activity-group.service'
import { ActivityMemberService } from '../activity-member/activity-member.service'
import { CourseGroupMemberEntity } from '../course-group-member/course-group-member.entity'
import { CourseGroupEntity } from '../course-group/course-group.entity'
import { CourseMemberEntity } from '../course-member/course-member.entity'
import { CourseMemberService } from '../course-member/course-member.service'
import { CourseNotificationService } from '../course-notification/course-notification.service'
import { CourseEntity } from '../entites/course.entity'
import { CourseSectionEntity } from '../section/section.entity'
import { ActivityDatesService } from './activity-dates.service'
import { ActivityEntity } from './activity.entity'
import { ActivityService } from './activity.service'

/** What a change of an activity writes, on a real Postgres. */
describe('ActivityService.update (integration)', () => {
  let testDb: TestDatabase
  let dataSource: DataSource
  let activities: Repository<ActivityEntity>
  let service: ActivityService

  beforeAll(async () => {
    testDb = await createTestDatabase([
      UserEntity,
      UserGroupEntity,
      CourseEntity,
      CourseMemberEntity,
      CourseGroupEntity,
      CourseSectionEntity,
      ActivityEntity,
      ActivityGroupEntity,
    ])
    dataSource = testDb.dataSource
    activities = dataSource.getRepository(ActivityEntity)
    const unused = {}
    const module = await Test.createTestingModule({
      providers: [
        ActivityService,
        { provide: CLS_REQ, useValue: {} },
        { provide: DatabaseService, useValue: { resolveVirtualColumns: async () => undefined } },
        { provide: ResourceFileService, useValue: unused },
        { provide: EventService, useValue: unused },
        { provide: CourseNotificationService, useValue: unused },
        { provide: ActivityMemberService, useValue: unused },
        { provide: CourseMemberService, useValue: unused },
        { provide: ActivityDatesService, useValue: unused },
        { provide: getRepositoryToken(ActivityEntity), useValue: activities },
        { provide: getRepositoryToken(ResourceEntity), useValue: unused },
        { provide: getRepositoryToken(CourseGroupMemberEntity), useValue: unused },
        { provide: getRepositoryToken(ActivityGroupEntity), useValue: unused },
        { provide: ActivityGroupService, useValue: unused },
        { provide: ResourceService, useValue: unused },
      ],
    }).compile()
    service = module.get(ActivityService)
  }, 60_000)

  afterAll(async () => {
    await testDb.teardown()
  })

  const seedCourse = async (name: string) => {
    const owner = await dataSource.getRepository(UserEntity).save({
      username: `update-${name}`,
      firstName: 'Test',
      lastName: name,
      email: `update-${name}@test.local`,
      role: UserRoles.teacher,
      active: true,
      lastActivity: new Date(),
    })
    const course = await dataSource.getRepository(CourseEntity).save({ name, ownerId: owner.id })
    const section = await dataSource
      .getRepository(CourseSectionEntity)
      .save({ courseId: course.id, name: 'Section 1', order: 0 })
    const activity = await activities.save(
      activities.create({
        courseId: course.id,
        sectionId: section.id,
        creatorId: owner.id,
        order: 0,
        source: { variables: { title: 'Quiz' } } as never,
      })
    )
    return { course, section, activity }
  }
  const rowOf = (id: string) => activities.findOneByOrFail({ id })

  it('writes the fields UpdateActivity declares and leaves the others a body names as they were', async () => {
    const mine = await seedCourse('mine')
    const other = await seedCourse('other')
    const before = await rowOf(mine.activity.id)

    await service.update(mine.course.id, mine.activity.id, {
      graded: true,
      hidden: true,
      sectionId: other.section.id,
      restrictions: [{ restriction: [{ type: 'Others', config: { enabled: true } }] }],
      source: { variables: { title: 'Replaced' } },
      isChallenge: true,
      order: 5,
      creatorId: other.activity.creatorId,
    } as never)

    const after = await rowOf(mine.activity.id)
    expect(after).toMatchObject({ graded: true, hidden: true })
    expect(after).toMatchObject({
      sectionId: mine.section.id,
      restrictions: before.restrictions,
      source: { variables: { title: 'Quiz' } },
      isChallenge: false,
      order: 0,
      creatorId: mine.activity.creatorId,
    })
  })

  it('answers a change that changes nothing without an error', async () => {
    const { course, activity } = await seedCourse('unchanged')

    await expect(service.update(course.id, activity.id, { graded: false })).resolves.toMatchObject({ graded: false })
    await expect(service.update(course.id, activity.id, {})).resolves.toMatchObject({ id: activity.id })
    expect(await rowOf(activity.id)).toMatchObject({ graded: false })
  })

  it('writes the settings into the source and keeps the rest of it', async () => {
    const { course, activity } = await seedCourse('settings')

    await service.update(course.id, activity.id, { activitySettings: { duration: 600 } as never })

    expect((await rowOf(activity.id)).source.variables).toEqual({ title: 'Quiz', settings: { duration: 600 } })
  })

  it('changes nothing of an activity of another course', async () => {
    const mine = await seedCourse('owner')
    const other = await seedCourse('foreign')

    await expect(service.update(mine.course.id, other.activity.id, { hidden: true })).rejects.toMatchObject({
      message: `CourseActivity not found: ${other.activity.id}`,
    })
    expect(await rowOf(other.activity.id)).toMatchObject({ hidden: false })
  })
})
