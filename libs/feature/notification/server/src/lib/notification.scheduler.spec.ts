import { NotificationScheduler } from './notification.scheduler'
import { NotificationService } from './notification.service'

describe('NotificationScheduler', () => {
  it('deletes the expired notifications', async () => {
    const service = { deleteExpired: jest.fn().mockResolvedValue(3) }

    await new NotificationScheduler(service as unknown as NotificationService).deleteExpired()

    expect(service.deleteExpired).toHaveBeenCalledTimes(1)
  })
})
