import { Test } from '@nestjs/testing'
import { getRepositoryToken } from '@nestjs/typeorm'
import { MockRepository, mockRepository, mockSelectQueryBuilder } from '@platon/core/testing/server'
import { DataSource } from 'typeorm'
import { CourseNotificationService } from '../course-notification/course-notification.service'
import { ActivityMemberEntity } from './activity-member.entity'
import { ActivityMemberService } from './activity-member.service'
import { ActivityMemberView } from './activity-member.view'

describe('ActivityMemberService', () => {
  let service: ActivityMemberService
  let repository: MockRepository<ActivityMemberEntity>
  let view: MockRepository<ActivityMemberView>
  let dataSource: { transaction: jest.Mock }
  let notificationService: jest.Mocked<Pick<CourseNotificationService, 'notifyActivityMemberBeingCreated'>>

  beforeEach(async () => {
    repository = mockRepository<ActivityMemberEntity>()
    view = mockRepository<ActivityMemberView>()
    dataSource = { transaction: jest.fn() }
    notificationService = { notifyActivityMemberBeingCreated: jest.fn().mockResolvedValue(undefined) }

    const module = await Test.createTestingModule({
      providers: [
        ActivityMemberService,
        { provide: DataSource, useValue: dataSource },
        { provide: CourseNotificationService, useValue: notificationService },
        { provide: getRepositoryToken(ActivityMemberView), useValue: view },
        { provide: getRepositoryToken(ActivityMemberEntity), useValue: repository },
      ],
    }).compile()

    service = module.get(ActivityMemberService)
  })

  afterEach(() => {
    jest.clearAllMocks()
  })

  describe('findById', () => {
    it('devrait masquer le user non résolu', async () => {
      const qb = mockSelectQueryBuilder<ActivityMemberEntity>()
      qb.getOne.mockResolvedValue({ id: 'm1', user: {} } as never)
      repository.createQueryBuilder.mockReturnValue(qb)

      const result = await service.findById('activity-1', 'm1')

      expect(result.get().user).toBeUndefined()
    })
  })

  describe('search', () => {
    it('devrait retourner les membres de la vue et le total', async () => {
      const members = [
        {
          id: 'u1',
          activityId: 'activity-1',
          username: 'user1',
        },
        {
          id: 'u2',
          activityId: 'activity-1',
          username: 'user2',
        },
      ] as ActivityMemberView[]

      view.findAndCount.mockResolvedValue([members, 2])

      const result = await service.search('activity-1')

      expect(view.findAndCount).toHaveBeenCalledWith({
        where: { activityId: 'activity-1' },
      })

      expect(result).toEqual([members, 2])
    })

    it('devrait retourner une liste vide si aucun membre', async () => {
      view.findAndCount.mockResolvedValue([[], 0])

      await expect(service.search('activity-1')).resolves.toEqual([[], 0])
    })
  })

  describe('isMember', () => {
    it('devrait retourner true si trouvé', async () => {
      view.findOne.mockResolvedValue({ id: 'u1' } as ActivityMemberView)

      await expect(service.isMember('activity-1', 'u1')).resolves.toBe(true)

      expect(view.findOne).toHaveBeenCalledWith({
        where: { activityId: 'activity-1', id: 'u1' },
        select: { id: true },
      })
    })

    it('devrait retourner false sinon', async () => {
      view.findOne.mockResolvedValue(null)

      await expect(service.isMember('activity-1', 'u1')).resolves.toBe(false)
    })
  })
})
