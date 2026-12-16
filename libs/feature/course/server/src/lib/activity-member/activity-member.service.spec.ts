import { Test } from '@nestjs/testing'
import { getRepositoryToken } from '@nestjs/typeorm'
import { MockRepository, mockRepository } from '@platon/core/testing/server'
import { ActivityMemberService } from './activity-member.service'
import { ActivityMemberView } from './activity-member.view'

describe('ActivityMemberService', () => {
  let service: ActivityMemberService
  let view: MockRepository<ActivityMemberView>

  beforeEach(async () => {
    view = mockRepository<ActivityMemberView>()

    const module = await Test.createTestingModule({
      providers: [ActivityMemberService, { provide: getRepositoryToken(ActivityMemberView), useValue: view }],
    }).compile()

    service = module.get(ActivityMemberService)
  })

  describe('isMember', () => {
    it('is true when the view holds the person for the activity', async () => {
      view.findOne.mockResolvedValue({ id: 'u1' } as ActivityMemberView)

      await expect(service.isMember('activity-1', 'u1')).resolves.toBe(true)

      expect(view.findOne).toHaveBeenCalledWith({
        where: { activityId: 'activity-1', id: 'u1' },
        select: { id: true },
      })
    })

    it('is false otherwise', async () => {
      view.findOne.mockResolvedValue(null)

      await expect(service.isMember('activity-1', 'u1')).resolves.toBe(false)
    })
  })
})
