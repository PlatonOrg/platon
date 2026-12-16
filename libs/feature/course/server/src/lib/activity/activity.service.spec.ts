import { Test } from '@nestjs/testing'
import { getRepositoryToken } from '@nestjs/typeorm'
import { ForbiddenResponse, NotFoundResponse, User } from '@platon/core/common'
import { DatabaseService, EventService } from '@platon/core/server'
import { MockRepository, mockRepository, mockSelectQueryBuilder } from '@platon/core/testing/server'
import { ResourceEntity, ResourceFileService, ResourceService } from '@platon/feature/resource/server'
import { CLS_REQ } from 'nestjs-cls'
import { Optional } from 'typescript-optional'
import { ActivityGroupService } from '../activity-group/activity-group.service'
import { ActivityMemberService } from '../activity-member/activity-member.service'
import { ActivityMemberView } from '../activity-member/activity-member.view'
import { CourseGroupMemberEntity } from '../course-group-member/course-group-member.entity'
import { CourseMemberService } from '../course-member/course-member.service'
import { ActivityDatesService } from './activity-dates.service'
import { ActivityGroupEntity } from '../activity-group/activity-group.entity'
import { ActivityEntity } from './activity.entity'
import { ActivityService } from './activity.service'
import { ON_RELOAD_ACTIVITY_EVENT } from './activity.event'
import { CourseNotificationService } from '../course-notification/course-notification.service'
import { In } from 'typeorm'

describe('ActivityService', () => {
  let service: ActivityService
  let repository: MockRepository<ActivityEntity>
  let resourceRepository: MockRepository<ResourceEntity>
  let courseGroupMemberRepository: MockRepository<CourseGroupMemberEntity>
  let activityGroupRepository: MockRepository<ActivityGroupEntity>
  let fileService: jest.Mocked<Pick<ResourceFileService, 'compile'>>
  let eventService: jest.Mocked<Pick<EventService, 'emit' | 'emitAsync'>>
  let databaseService: jest.Mocked<Pick<DatabaseService, 'resolveVirtualColumns'>>
  let notificationService: jest.Mocked<Pick<CourseNotificationService, 'notifyActivityBeingClosed'>>
  let activityMemberService: jest.Mocked<Pick<ActivityMemberService, 'isMember'>>
  let courseMemberService: jest.Mocked<Pick<CourseMemberService, 'hasWritePermission'>>
  let activityDatesService: jest.Mocked<
    Pick<ActivityDatesService, 'updateActivitiesDates' | 'reopenOrCloseAllRestrictions'>
  >
  let activityGroupService: jest.Mocked<Pick<ActivityGroupService, 'isUserInActivityGroup' | 'numberOfGroups'>>
  let resourceService: jest.Mocked<Pick<ResourceService, 'findByIdOrCode'>>
  let request: { user: User }

  const buildActivity = (overrides: Partial<ActivityEntity> = {}): ActivityEntity =>
    ({
      id: 'activity-1',
      courseId: 'course-1',
      creatorId: 'creator-1',
      source: { variables: {} },
      restrictions: [],
      ...overrides,
    } as unknown as ActivityEntity)

  beforeEach(async () => {
    repository = mockRepository<ActivityEntity>()
    resourceRepository = mockRepository<ResourceEntity>()
    resourceRepository.find.mockResolvedValue([])
    courseGroupMemberRepository = mockRepository<CourseGroupMemberEntity>()
    activityGroupRepository = mockRepository<ActivityGroupEntity>()
    fileService = { compile: jest.fn() }
    eventService = { emit: jest.fn(), emitAsync: jest.fn().mockResolvedValue([]) }
    databaseService = { resolveVirtualColumns: jest.fn().mockResolvedValue(undefined) }
    notificationService = { notifyActivityBeingClosed: jest.fn().mockResolvedValue(undefined) }
    activityMemberService = { isMember: jest.fn() }
    courseMemberService = { hasWritePermission: jest.fn().mockResolvedValue(false) }
    activityDatesService = {
      updateActivitiesDates: jest.fn().mockResolvedValue(undefined),
      reopenOrCloseAllRestrictions: jest.fn().mockResolvedValue(undefined),
    }
    activityGroupService = { isUserInActivityGroup: jest.fn(), numberOfGroups: jest.fn() }
    resourceService = { findByIdOrCode: jest.fn() }
    request = { user: { id: 'user-1', role: 'student' } as User }

    const module = await Test.createTestingModule({
      providers: [
        ActivityService,
        { provide: CLS_REQ, useValue: request },
        { provide: ResourceFileService, useValue: fileService },
        { provide: EventService, useValue: eventService },
        { provide: DatabaseService, useValue: databaseService },
        { provide: CourseNotificationService, useValue: notificationService },
        { provide: ActivityMemberService, useValue: activityMemberService },
        { provide: CourseMemberService, useValue: courseMemberService },
        { provide: ActivityDatesService, useValue: activityDatesService },
        { provide: getRepositoryToken(ActivityEntity), useValue: repository },
        { provide: getRepositoryToken(ResourceEntity), useValue: resourceRepository },
        { provide: getRepositoryToken(CourseGroupMemberEntity), useValue: courseGroupMemberRepository },
        { provide: getRepositoryToken(ActivityGroupEntity), useValue: activityGroupRepository },
        { provide: ActivityGroupService, useValue: activityGroupService },
        { provide: ResourceService, useValue: resourceService },
      ],
    }).compile()

    service = module.get(ActivityService)
  })

  afterEach(() => {
    jest.clearAllMocks()
  })

  describe('search', () => {
    beforeEach(() => {
      const subQb = {
        select: jest.fn().mockReturnThis(),
        leftJoin: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getQuery: jest.fn().mockReturnValue('SELECT user_id'),
      }
      courseGroupMemberRepository.createQueryBuilder.mockReturnValue(subQb as never)

      const activityGroupSubQb = {
        select: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        getQuery: jest.fn().mockReturnValue('SELECT activity_group_id'),
      }

      activityGroupRepository.createQueryBuilder.mockReturnValue(activityGroupSubQb as never)
    })

    it('devrait utiliser une requête simple pour un utilisateur ayant le droit effectif d’écriture du cours', async () => {
      courseMemberService.hasWritePermission.mockResolvedValue(true)
      const qb = mockSelectQueryBuilder<ActivityEntity>()
      qb.getManyAndCount.mockResolvedValue([[], 0])
      repository.createQueryBuilder.mockReturnValue(qb)

      await service.search('course-1')

      expect(courseMemberService.hasWritePermission).toHaveBeenCalledWith('course-1', request.user)
      expect(qb.where).toHaveBeenCalledWith(`activity.course_id = :courseId`, { courseId: 'course-1' })
      expect(qb.leftJoin).not.toHaveBeenCalled()
    })

    it('devrait joindre les membres et appliquer la visibilité pour un utilisateur sans droit d’écriture', async () => {
      const qb = mockSelectQueryBuilder<ActivityEntity>()
      qb.getManyAndCount.mockResolvedValue([[], 0])
      repository.createQueryBuilder.mockReturnValue(qb)

      await service.search('course-1')

      expect(qb.leftJoin).toHaveBeenCalledWith(
        ActivityMemberView,
        'member',
        'member.activity_id = activity.id AND member.id = :userId',
        { userId: 'user-1' }
      )
      expect(qb.leftJoin).toHaveBeenCalledWith('activity.section', 'section')
      expect(qb.andWhere).toHaveBeenCalledWith(
        '((COALESCE(activity.hidden, false) = false AND COALESCE(section.hidden, false) = false) OR activity.creator_id = :creatorId)',
        { creatorId: 'user-1' }
      )
    })

    it("devrait donner au créateur les droits d'écriture sur son activité, sans droit d'écriture sur le cours", async () => {
      const qb = mockSelectQueryBuilder<ActivityEntity>()
      const own = buildActivity({ creatorId: 'user-1' })
      const other = buildActivity({ id: 'activity-2', creatorId: 'someone-else' })
      qb.getManyAndCount.mockResolvedValue([[own, other], 2])
      repository.createQueryBuilder.mockReturnValue(qb)

      await service.search('course-1')

      expect(own.permissions).toEqual({ answer: true, update: true, viewStats: true, viewResource: true })
      expect(other.permissions).toEqual({ answer: true, update: false, viewStats: false, viewResource: false })
    })

    it('ne recalcule le droit d’écriture qu’une fois par cours pour une liste d’activités', async () => {
      const qb = mockSelectQueryBuilder<ActivityEntity>()
      qb.getManyAndCount.mockResolvedValue([[buildActivity(), buildActivity({ id: 'activity-2' })], 2])
      repository.createQueryBuilder.mockReturnValue(qb)

      await service.search('course-1')

      // Une fois dans canSeeHidden, puis une fois dans addVirtualColumns pour ce cours.
      expect(courseMemberService.hasWritePermission).toHaveBeenCalledTimes(2)
    })

    it('un admin plateforme rétrogradé dans le cours reste soumis au filtre des membres', async () => {
      request.user = { ...request.user, role: 'admin' } as User
      courseMemberService.hasWritePermission.mockResolvedValue(false)
      const qb = mockSelectQueryBuilder<ActivityEntity>()
      qb.getManyAndCount.mockResolvedValue([[], 0])
      repository.createQueryBuilder.mockReturnValue(qb)

      await service.search('course-1')

      expect(qb.leftJoin).toHaveBeenCalled()
      expect(qb.andWhere).toHaveBeenCalled()
    })

    it('devrait filtrer par sectionId et challenge', async () => {
      request.user = { ...request.user, role: 'admin' } as User
      courseMemberService.hasWritePermission.mockResolvedValue(true)
      const qb = mockSelectQueryBuilder<ActivityEntity>()
      qb.getManyAndCount.mockResolvedValue([[], 0])
      repository.createQueryBuilder.mockReturnValue(qb)

      await service.search('course-1', { sectionId: 'section-1', challenge: true })

      expect(qb.andWhere).toHaveBeenCalledWith(`section_id = :sectionId`, { sectionId: 'section-1' })
      expect(qb.andWhere).toHaveBeenCalledWith(`is_challenge = :isChallenge`, { isChallenge: true })
    })

    it('devrait utiliser le repository ActivityGroupEntity pour créer la sous-requête des groupes', async () => {
      const qb = mockSelectQueryBuilder<ActivityEntity>()
      qb.getManyAndCount.mockResolvedValue([[], 0])
      repository.createQueryBuilder.mockReturnValue(qb)

      const activityGroupSubQb = {
        select: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        getQuery: jest.fn().mockReturnValue('SELECT activity_group_id'),
      }
      activityGroupRepository.createQueryBuilder.mockReturnValue(activityGroupSubQb as never)

      await service.search('course-1')
      expect(activityGroupRepository.createQueryBuilder).toHaveBeenCalledWith('activityGroup')
      expect(activityGroupSubQb.select).toHaveBeenCalledWith('activityGroup.id')
      expect(activityGroupSubQb.where).toHaveBeenCalledWith('activityGroup.activity_id = activity.id')
    })
  })

  describe('hasWritePermission', () => {
    it("devrait accorder l'écriture au créateur de l'activité sans lire ses droits sur le cours", async () => {
      await expect(service.hasWritePermission(buildActivity({ creatorId: 'user-1' }), request.user)).resolves.toBe(true)
      expect(courseMemberService.hasWritePermission).not.toHaveBeenCalled()
    })

    it("devrait suivre le droit d'écriture sur le cours pour un autre utilisateur", async () => {
      courseMemberService.hasWritePermission.mockResolvedValueOnce(true).mockResolvedValueOnce(false)

      await expect(service.hasWritePermission(buildActivity(), request.user)).resolves.toBe(true)
      await expect(service.hasWritePermission(buildActivity(), request.user)).resolves.toBe(false)
      expect(courseMemberService.hasWritePermission).toHaveBeenCalledWith('course-1', request.user)
    })

    it("devrait refuser l'écriture sans utilisateur", async () => {
      await expect(service.hasWritePermission(buildActivity(), undefined)).resolves.toBe(false)
    })
  })

  describe('findByIdForUser', () => {
    it("devrait lever une NotFoundResponse si l'activité n'existe pas", async () => {
      const qb = mockSelectQueryBuilder<ActivityEntity>()
      qb.getOne.mockResolvedValue(null)
      repository.createQueryBuilder.mockReturnValue(qb)

      await expect(service.findByIdForUser('activity-1', request.user)).rejects.toBeInstanceOf(NotFoundResponse)
    })

    it("devrait autoriser le créateur de l'activité, même cachée et même sans droit d'écriture sur le cours", async () => {
      const qb = mockSelectQueryBuilder<ActivityEntity>()
      const activity = buildActivity({ creatorId: 'user-1', hidden: true })
      qb.getOne.mockResolvedValue(activity)
      repository.createQueryBuilder.mockReturnValue(qb)

      await expect(service.findByIdForUser('activity-1', request.user)).resolves.toBe(activity)
      expect(activityMemberService.isMember).not.toHaveBeenCalled()
    })

    it('devrait autoriser un éditeur du cours même sans appartenance à l’activité', async () => {
      courseMemberService.hasWritePermission.mockResolvedValue(true)
      const qb = mockSelectQueryBuilder<ActivityEntity>()
      const activity = buildActivity({ creatorId: 'someone-else', hidden: true })
      qb.getOne.mockResolvedValue(activity)
      repository.createQueryBuilder.mockReturnValue(qb)

      await expect(service.findByIdForUser('activity-1', request.user)).resolves.toBe(activity)
      expect(courseMemberService.hasWritePermission).toHaveBeenCalledWith('course-1', request.user)
      expect(activityMemberService.isMember).not.toHaveBeenCalled()
    })

    it('ne devrait pas traiter un admin plateforme rétrogradé comme un éditeur du cours', async () => {
      request.user = { ...request.user, role: 'admin' } as User
      courseMemberService.hasWritePermission.mockResolvedValue(false)
      const qb = mockSelectQueryBuilder<ActivityEntity>()
      const activity = buildActivity({ creatorId: 'someone-else' })
      qb.getOne.mockResolvedValue(activity)
      repository.createQueryBuilder.mockReturnValue(qb)
      // La vérification d'appartenance échoue pour cet utilisateur.
      activityGroupService.isUserInActivityGroup.mockResolvedValue(false)
      activityMemberService.isMember.mockResolvedValue(false)
      activityGroupService.numberOfGroups.mockResolvedValue(0)

      await expect(service.findByIdForUser('activity-1', request.user)).rejects.toBeInstanceOf(ForbiddenResponse)
      expect(courseMemberService.hasWritePermission).toHaveBeenCalledWith('course-1', request.user)
    })

    it("devrait lever une ForbiddenResponse si aucune condition d'accès n'est remplie", async () => {
      const qb = mockSelectQueryBuilder<ActivityEntity>()
      const activity = buildActivity({ creatorId: 'someone-else' })
      qb.getOne.mockResolvedValue(activity)
      repository.createQueryBuilder.mockReturnValue(qb)
      activityGroupService.isUserInActivityGroup.mockResolvedValue(false)
      activityMemberService.isMember.mockResolvedValue(false)
      activityGroupService.numberOfGroups.mockResolvedValue(0)

      await expect(service.findByIdForUser('activity-1', request.user)).rejects.toBeInstanceOf(ForbiddenResponse)
    })
  })

  describe('findByActivityId', () => {
    it('devrait retourner Optional.empty() si non trouvé', async () => {
      const qb = mockSelectQueryBuilder<ActivityEntity>()
      qb.getOne.mockResolvedValue(null)
      repository.createQueryBuilder.mockReturnValue(qb)

      expect((await service.findByActivityId('activity-1')).isEmpty()).toBe(true)
    })

    it('devrait mettre à jour les dates et colonnes virtuelles si trouvé', async () => {
      const qb = mockSelectQueryBuilder<ActivityEntity>()
      const activity = buildActivity()
      qb.getOne.mockResolvedValue(activity)
      repository.createQueryBuilder.mockReturnValue(qb)
      courseMemberService.hasWritePermission.mockResolvedValue(true)

      const result = await service.findByActivityId('activity-1')

      expect(activityDatesService.updateActivitiesDates).toHaveBeenCalledWith([activity])
      expect(databaseService.resolveVirtualColumns).toHaveBeenCalled()
      expect(result.get()).toBe(activity)
    })
  })

  describe('findActivitiesByCourseId', () => {
    it('devrait retourner Optional.empty() sans activité', async () => {
      repository.find.mockResolvedValue([])

      await expect((await service.findActivitiesByCourseId('course-1')).isEmpty()).toBe(true)
    })

    it('devrait retourner les activités trouvées', async () => {
      const activities = [buildActivity()]
      repository.find.mockResolvedValue(activities)

      await expect((await service.findActivitiesByCourseId('course-1')).get()).toBe(activities)
    })
  })

  describe('create', () => {
    it("devrait démarrer à l'ordre 1 sans activité existante", async () => {
      repository.maximum.mockResolvedValue(null)
      const saved = buildActivity({ order: 1 })
      repository.save.mockResolvedValue(saved)

      await service.create({ courseId: 'course-1', sectionId: 'section-1' })

      expect(repository.save).toHaveBeenCalledWith(
        expect.objectContaining({ courseId: 'course-1', sectionId: 'section-1', order: 1 })
      )
    })

    it("devrait incrémenter l'ordre maximum existant", async () => {
      repository.maximum.mockResolvedValue(5)
      repository.save.mockResolvedValue(buildActivity({ order: 6 }))

      await service.create({ courseId: 'course-1', sectionId: 'section-1' })

      expect(repository.save).toHaveBeenCalledWith(expect.objectContaining({ order: 6 }))
    })
  })

  it('createActivities devrait accepter une liste vide sans interroger la base', async () => {
    await expect(service.createActivities([])).resolves.toEqual([])
    expect(repository.maximum).not.toHaveBeenCalled()
    expect(repository.save).not.toHaveBeenCalled()
  })

  describe('updateActivitesOrder', () => {
    it('devrait sauvegarder les ids avec leur index comme ordre', async () => {
      const ids = [
        '11111111-1111-4111-8111-111111111111',
        '22222222-2222-4222-8222-222222222222',
        '33333333-3333-4333-8333-333333333333',
      ]

      const manager = {
        find: jest.fn().mockResolvedValue(ids.map((id) => ({ id }))),
        update: jest.fn().mockResolvedValue(undefined),
      }

      Object.assign(repository, {
        manager: {
          transaction: jest
            .fn()
            .mockImplementation(async (callback: (m: typeof manager) => Promise<void>) => callback(manager)),
        },
      })

      await service.updateActivitesOrder('course-1', ids)

      expect(manager.find).toHaveBeenCalledWith(
        ActivityEntity,
        expect.objectContaining({
          where: {
            courseId: 'course-1',
            id: In(ids),
          },
        })
      )

      expect(manager.update).toHaveBeenCalledTimes(3)

      expect(manager.update).toHaveBeenNthCalledWith(
        1,
        ActivityEntity,
        { id: ids[0], courseId: 'course-1' },
        { order: 0 }
      )

      expect(manager.update).toHaveBeenNthCalledWith(
        2,
        ActivityEntity,
        { id: ids[1], courseId: 'course-1' },
        { order: 1 }
      )

      expect(manager.update).toHaveBeenNthCalledWith(
        3,
        ActivityEntity,
        { id: ids[2], courseId: 'course-1' },
        { order: 2 }
      )
    })

    it("devrait ignorer les IDs invalides ou d'un autre cours et ne mettre à jour que ceux du cours", async () => {
      const validOwnedId = '11111111-1111-4111-8111-111111111111'
      const validOtherCourseId = '22222222-2222-4222-8222-222222222222'
      const invalidId = 'not-a-uuid'

      const manager = {
        find: jest.fn().mockResolvedValue([{ id: validOwnedId }]),
        update: jest.fn().mockResolvedValue(undefined),
      }
      Object.assign(repository, {
        manager: {
          transaction: jest.fn().mockImplementation(async (cb) => cb(manager)),
        },
      })
      await expect(
        service.updateActivitesOrder('course-1', [validOwnedId, validOtherCourseId, invalidId])
      ).resolves.toBeUndefined()

      expect(manager.find).toHaveBeenCalledWith(
        ActivityEntity,
        expect.objectContaining({
          where: { courseId: 'course-1', id: In([validOwnedId, validOtherCourseId]) },
        })
      )
      expect(manager.update).toHaveBeenCalledTimes(1)
      expect(manager.update).toHaveBeenCalledWith(
        ActivityEntity,
        { id: validOwnedId, courseId: 'course-1' },
        { order: 0 }
      )
    })
  })

  describe('update', () => {
    const where = { id: 'activity-1', courseId: 'course-1' }

    it("devrait lever une NotFoundResponse si l'activité n'existe pas", async () => {
      repository.findOne.mockResolvedValue(null)

      await expect(service.update('course-1', 'activity-1', {})).rejects.toBeInstanceOf(NotFoundResponse)
      expect(repository.update).not.toHaveBeenCalled()
    })

    it("devrait appeler le guard avant l'écriture", async () => {
      const activity = buildActivity()
      repository.findOne.mockResolvedValue(activity)
      const guard = jest.fn().mockRejectedValue(new Error('refused'))

      await expect(service.update('course-1', 'activity-1', { graded: true }, guard)).rejects.toThrow('refused')

      expect(guard).toHaveBeenCalledWith(activity)
      expect(repository.update).not.toHaveBeenCalled()
    })

    it('devrait écrire activitySettings dans source.variables.settings', async () => {
      repository.findOne.mockResolvedValue(buildActivity({ source: { variables: {} } as never }))

      await service.update('course-1', 'activity-1', { activitySettings: { foo: 'bar' } as never })

      expect(repository.update).toHaveBeenCalledWith(where, { source: { variables: { settings: { foo: 'bar' } } } })
    })

    it('devrait écrire les champs de UpdateActivity, hidden compris', async () => {
      repository.findOne.mockResolvedValue(buildActivity())
      const openAt = new Date('2026-01-05T08:00:00Z')

      const result = await service.update('course-1', 'activity-1', {
        openAt,
        closeAt: null,
        colorHue: 120,
        hidden: true,
        ignoreRestrictions: false,
        code: 'ABC123',
        graded: true,
      })

      expect(repository.update).toHaveBeenCalledWith(where, {
        openAt,
        closeAt: null,
        colorHue: 120,
        hidden: true,
        ignoreRestrictions: false,
        code: 'ABC123',
        graded: true,
      })
      expect(result).toMatchObject({ id: 'activity-1', hidden: true, graded: true, code: 'ABC123' })
    })

    it('devrait ignorer les champs que UpdateActivity ne déclare pas', async () => {
      repository.findOne.mockResolvedValue(buildActivity())

      await service.update('course-1', 'activity-1', {
        graded: true,
        id: 'spoofed',
        courseId: 'course-2',
        creatorId: 'spoofed',
        sectionId: 'section-of-course-2',
        restrictions: [{ restriction: [] }],
        source: { variables: {} },
        isChallenge: true,
        order: 0,
        createdAt: new Date(0),
        title: 'virtual',
      } as never)

      expect(repository.update).toHaveBeenCalledWith(where, { graded: true })
    })

    it('ne devrait rien écrire quand le corps ne nomme aucun champ modifiable', async () => {
      repository.findOne.mockResolvedValue(buildActivity())

      const result = await service.update('course-1', 'activity-1', { sectionId: 'x' } as never)

      expect(repository.update).not.toHaveBeenCalled()
      expect(result).toMatchObject({ id: 'activity-1' })
    })
  })

  describe('updateRestrictions', () => {
    it('devrait écrire les restrictions', async () => {
      repository.findOne.mockResolvedValue(buildActivity())
      const restrictions = [{ restriction: [{ type: 'Others', config: { enabled: true } }] }] as never

      await service.updateRestrictions('course-1', 'activity-1', restrictions)

      expect(repository.update).toHaveBeenCalledWith({ id: 'activity-1', courseId: 'course-1' }, { restrictions })
    })
  })

  describe('reload', () => {
    it("devrait lever une NotFoundResponse si l'activité n'existe pas", async () => {
      repository.findOne.mockResolvedValue(null)

      await expect(service.reload('course-1', 'activity-1', {} as never)).rejects.toBeInstanceOf(NotFoundResponse)
    })

    it('devrait recompiler la source en conservant activitySettings et émettre un événement', async () => {
      const activity = buildActivity({
        source: { resource: 'res-1', variables: { settings: { foo: 'bar' } } } as never,
      })
      repository.findOne.mockResolvedValue(activity)
      fileService.compile.mockResolvedValue({
        source: { variables: {} },
      } as never)
      repository.save.mockImplementation(async (a) => a as ActivityEntity)

      const result = await service.reload('course-1', 'activity-1', { version: 'v2' } as never)

      expect(fileService.compile).toHaveBeenCalledWith({ resourceId: 'res-1', version: 'v2' })
      expect(result.source.variables.settings).toEqual({ foo: 'bar' })
      expect(eventService.emitAsync).toHaveBeenCalledWith(ON_RELOAD_ACTIVITY_EVENT, expect.anything())
    })

    it("ne devrait pas enregistrer l'activité si la mise à jour des sessions échoue", async () => {
      const activity = buildActivity({
        source: { resource: 'res-1', variables: { settings: {} } } as never,
      })
      repository.findOne.mockResolvedValue(activity)
      fileService.compile.mockResolvedValue({ source: { variables: {} } } as never)
      eventService.emitAsync.mockRejectedValue(new Error('boom'))

      await expect(service.reload('course-1', 'activity-1', {} as never)).rejects.toThrow('boom')
      expect(repository.save).not.toHaveBeenCalled()
    })
  })

  describe('reloadPreview', () => {
    const variables = (statement: string) => ({
      exerciseGroups: {
        0: {
          name: 'Groupe',
          grader: { type: 'empty' },
          exercises: [
            {
              id: 'e1',
              groupId: 0,
              resource: 'r1',
              version: 'latest',
              source: { dependencies: [], variables: { title: 'A faire', statement } },
            },
          ],
        },
      },
    })

    beforeEach(() => {
      const manager = {
        find: jest.fn().mockResolvedValue([]),
        update: jest.fn().mockResolvedValue(undefined),
      }

      Object.assign(repository, {
        manager: {
          transaction: jest
            .fn()
            .mockImplementation(async (callback: (m: typeof manager) => Promise<void>) => callback(manager)),
          query: jest.fn().mockResolvedValue([]),
        },
      })
      repository.findOne.mockResolvedValue(
        buildActivity({ source: { resource: 'res-1', variables: variables('avant') } as never })
      )
      fileService.compile.mockResolvedValue({ source: { variables: variables('après') } } as never)
    })

    it('devrait nommer un exercice par sa ressource, le titre pouvant venir de son modèle', async () => {
      resourceRepository.find.mockResolvedValue([{ id: 'r1', name: 'Listes chainées' } as ResourceEntity])

      const { exercises } = await service.reloadPreview('course-1', 'activity-1')

      expect(exercises.map(({ title, status }) => [title, status])).toEqual([['Listes chainées', 'modified']])
    })

    it('devrait se rabattre sur le titre si la ressource est introuvable', async () => {
      resourceRepository.find.mockResolvedValue([])

      const { exercises } = await service.reloadPreview('course-1', 'activity-1')

      expect(exercises[0].title).toEqual('A faire')
    })
  })

  describe('close', () => {
    it("devrait lever une NotFoundResponse si l'activité n'existe pas", async () => {
      repository.findOne.mockResolvedValue(null)

      await expect(service.close('course-1', 'activity-1')).rejects.toBeInstanceOf(NotFoundResponse)
    })

    it('devrait fermer les restrictions, notifier et mettre à jour closeAt', async () => {
      const activity = buildActivity()
      repository.findOne.mockResolvedValue(activity)
      repository.save.mockImplementation(async (a) => a as ActivityEntity)

      const result = await service.close('course-1', 'activity-1')

      expect(notificationService.notifyActivityBeingClosed).toHaveBeenCalledWith('activity-1')
      expect(activityDatesService.reopenOrCloseAllRestrictions).toHaveBeenCalledWith(activity, false)
      expect(result.closeAt).toBeInstanceOf(Date)
    })
  })

  describe('reopen', () => {
    it("devrait lever une NotFoundResponse si l'activité n'existe pas", async () => {
      repository.findOne.mockResolvedValue(null)

      await expect(service.reopen('course-1', 'activity-1')).rejects.toBeInstanceOf(NotFoundResponse)
    })

    it('devrait rouvrir les restrictions et remettre closeAt à null', async () => {
      const activity = buildActivity({ closeAt: new Date() })
      repository.findOne.mockResolvedValue(activity)
      repository.save.mockImplementation(async (a) => a as ActivityEntity)

      const result = await service.reopen('course-1', 'activity-1')

      expect(activityDatesService.reopenOrCloseAllRestrictions).toHaveBeenCalledWith(activity, true)
      expect(result.closeAt).toBeNull()
    })
  })

  describe('regenerateCode', () => {
    it("devrait lever une NotFoundResponse si l'activité n'existe pas", async () => {
      repository.findOne.mockResolvedValue(null)

      await expect(service.regenerateCode('course-1', 'activity-1')).rejects.toBeInstanceOf(NotFoundResponse)
    })

    it('devrait générer un nouveau code à 6 caractères', async () => {
      const activity = buildActivity()
      repository.findOne.mockResolvedValue(activity)
      repository.save.mockImplementation(async (a) => a as ActivityEntity)

      const result = await service.regenerateCode('course-1', 'activity-1')

      expect(result.code).toMatch(/^[0-9A-Z]{6}$/)
    })
  })

  describe('delete', () => {
    it("devrait lever une NotFoundResponse si l'activité n'existe pas", async () => {
      repository.findOne.mockResolvedValue(null)

      await expect(service.delete('course-1', 'activity-1')).rejects.toBeInstanceOf(NotFoundResponse)
    })

    it('devrait appeler le guard puis supprimer', async () => {
      const activity = buildActivity()
      repository.findOne.mockResolvedValue(activity)
      const guard = jest.fn()

      await service.delete('course-1', 'activity-1', guard)

      expect(guard).toHaveBeenCalledWith(activity)
      expect(repository.remove).toHaveBeenCalledWith(activity)
    })
  })

  describe('withActivity', () => {
    it('devrait appeler le consumer avec null si introuvable', async () => {
      repository.findOne.mockResolvedValue(null)
      const consumer = jest.fn()

      await service.withActivity('activity-1', consumer)

      expect(consumer).toHaveBeenCalledWith(null)
    })

    it("devrait appeler le consumer avec l'activité trouvée", async () => {
      const activity = buildActivity()
      repository.findOne.mockResolvedValue(activity)
      const consumer = jest.fn()

      await service.withActivity('activity-1', consumer)

      expect(consumer).toHaveBeenCalledWith(activity)
    })
  })

  describe('fromInput', () => {
    it('devrait ignorer les champs contrôlés par la route et ne pas muter le DTO', async () => {
      const input = { id: 'spoofed-id', courseId: 'spoofed-course', creatorId: 'spoofed-creator' }
      const result = await service.fromInput(input as never)

      expect(result.id).toBeUndefined()
      expect(result.courseId).toBeUndefined()
      expect(result.creatorId).toBeUndefined()
      expect(input).toEqual({
        id: 'spoofed-id',
        courseId: 'spoofed-course',
        creatorId: 'spoofed-creator',
      })
      expect(fileService.compile).not.toHaveBeenCalled()
    })

    it('devrait ne garder que sectionId, openAt, closeAt et isChallenge pour une création', async () => {
      const openAt = new Date('2026-01-05T08:00:00Z')

      const result = await service.fromInput({
        sectionId: 'section-1',
        openAt,
        isChallenge: true,
        order: 0,
        hidden: true,
        graded: true,
        code: 'ABC123',
        restrictions: [{ restriction: [] }],
        source: { variables: { title: 'spoofed' } },
      } as never)

      expect({ ...result }).toEqual({ sectionId: 'section-1', openAt, isChallenge: true })
    })

    it('devrait compiler la source et retirer resourceId/resourceVersion pour une création', async () => {
      fileService.compile.mockResolvedValue({ source: { variables: {} } } as never)

      const input = { resourceId: 'res-1', resourceVersion: 'v1' }
      const result = await service.fromInput(input as never)

      expect(fileService.compile).toHaveBeenCalledWith({ resourceId: 'res-1', version: 'v1' })
      expect((result as unknown as { resourceId?: string }).resourceId).toBeUndefined()
      expect(input).toEqual({ resourceId: 'res-1', resourceVersion: 'v1' })
    })

    it("devrait lever une NotFoundResponse avec le titre si l'activité liée à resourceId existe déjà", async () => {
      fileService.compile.mockRejectedValue(new Error('compile failed'))
      const qb = mockSelectQueryBuilder<ActivityEntity>()
      qb.getOne.mockResolvedValue(buildActivity({ id: 'existing', title: 'My activity' } as never))
      repository.createQueryBuilder.mockReturnValue(qb)

      await expect(service.fromInput({ resourceId: 'res-1', resourceVersion: 'v2' } as never)).rejects.toBeInstanceOf(
        NotFoundResponse
      )
    })

    it("devrait lever une NotFoundResponse avec le nom de la ressource si aucune activité liée n'existe mais la ressource oui", async () => {
      fileService.compile.mockRejectedValue(new Error('compile failed'))
      const qb = mockSelectQueryBuilder<ActivityEntity>()
      qb.getOne.mockResolvedValue(null)
      repository.createQueryBuilder.mockReturnValue(qb)
      resourceService.findByIdOrCode.mockResolvedValue(Optional.of({ name: 'My resource' } as ResourceEntity))

      await expect(service.fromInput({ resourceId: 'res-1', resourceVersion: 'v2' } as never)).rejects.toBeInstanceOf(
        NotFoundResponse
      )
    })

    it("devrait relancer l'erreur d'origine si ni activité ni ressource ne sont trouvées", async () => {
      const originalError = new Error('compile failed')
      fileService.compile.mockRejectedValue(originalError)
      const qb = mockSelectQueryBuilder<ActivityEntity>()
      qb.getOne.mockResolvedValue(null)
      repository.createQueryBuilder.mockReturnValue(qb)
      resourceService.findByIdOrCode.mockResolvedValue(Optional.empty())

      await expect(service.fromInput({ resourceId: 'res-1', resourceVersion: 'v2' } as never)).rejects.toBe(
        originalError
      )
    })
  })

  describe('getCourseColors', () => {
    it('devrait ignorer les couleurs indéfinies ou négatives', async () => {
      repository.find.mockResolvedValue([
        buildActivity({ colorHue: undefined }),
        buildActivity({ colorHue: -1 }),
        buildActivity({ colorHue: 5 }),
      ] as never)

      await expect(service.getCourseColors('course-1')).resolves.toEqual([5])
    })

    it('devrait trier les couleurs par fréquence décroissante', async () => {
      repository.find.mockResolvedValue([
        buildActivity({ colorHue: 1 }),
        buildActivity({ colorHue: 2 }),
        buildActivity({ colorHue: 2 }),
      ] as never)

      await expect(service.getCourseColors('course-1')).resolves.toEqual([2, 1])
    })
  })
})
