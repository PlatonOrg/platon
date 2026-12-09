import { Injectable, Logger } from '@nestjs/common'
import { Cron } from '@nestjs/schedule'
import { NotificationService } from './notification.service'

@Injectable()
export class NotificationScheduler {
  private readonly logger = new Logger(NotificationScheduler.name)

  constructor(private readonly service: NotificationService) {}

  // Every Monday at 4:30am
  @Cron('30 4 * * 1')
  async deleteExpired(): Promise<void> {
    const deleted = await this.service.deleteExpired()
    this.logger.log(`Deleted ${deleted} expired notifications`)
  }
}
