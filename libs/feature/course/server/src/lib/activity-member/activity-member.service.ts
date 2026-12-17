import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'
import { ActivityMemberView } from './activity-member.view'

@Injectable()
export class ActivityMemberService {
  constructor(
    @InjectRepository(ActivityMemberView)
    private readonly view: Repository<ActivityMemberView>
  ) {}

  /** Whether `userId` is a member, in person, of the course of the activity. */
  async isMember(activityId: string, userId: string): Promise<boolean> {
    const result = await this.view.findOne({
      where: { activityId, id: userId },
      select: { id: true },
    })
    return result != null
  }
}
