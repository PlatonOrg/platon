import { Injectable, Logger } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { DataSource, IsNull, Not, Repository } from 'typeorm'
import { Optional } from 'typescript-optional'
import { CourseNotificationService } from '../course-notification/course-notification.service'
import { ActivityMemberEntity } from './activity-member.entity'
import { ActivityMemberView } from './activity-member.view'

@Injectable()
export class ActivityMemberService {
  private readonly logger = new Logger(ActivityMemberService.name)

  constructor(
    private readonly dataSource: DataSource,
    private readonly notificationService: CourseNotificationService,

    @InjectRepository(ActivityMemberView)
    private readonly view: Repository<ActivityMemberView>,
    @InjectRepository(ActivityMemberEntity)
    private readonly repository: Repository<ActivityMemberEntity>
  ) {}

  async findById(activityId: string, id: string): Promise<Optional<ActivityMemberEntity>> {
    const query = this.repository.createQueryBuilder('amember')
    query.leftJoinAndSelect('amember.user', 'user')
    query.leftJoinAndSelect('amember.member', 'member')
    query.leftJoinAndSelect('member.group', 'group')
    query.leftJoinAndSelect('group.users', 'groupusers')

    query.where('amember.activity_id = :activityId', { activityId }).andWhere('amember.id = :id', { id })

    const member = await query.getOne()
    if (member && !member.user?.id) {
      member.user = undefined
    }

    return Optional.ofNullable(member)
  }

  async search(activityId: string): Promise<[ActivityMemberEntity[], number]> {
    const query = this.repository.createQueryBuilder('amember')
    query.leftJoinAndSelect('amember.user', 'user')
    query.leftJoinAndSelect('amember.member', 'member')
    query.leftJoinAndSelect('member.group', 'group')
    query.leftJoinAndSelect('group.users', 'groupusers')

    query.where('activity_id = :activityId', { activityId })

    const [members, count] = await query.getManyAndCount()
    members.forEach((member) => {
      member.user = member.user?.id ? member.user : undefined
    })

    return [members, count]
  }

  async isMember(activityId: string, userId: string): Promise<boolean> {
    const result = await this.view.findOne({
      where: { activityId, id: userId },
    })
    return result != null
  }

  async isPrivateMember(activityId: string, userId: string): Promise<boolean> {
    const result = await this.view.findOne({
      where: { activityId, id: userId },
    })
    if (result == null) {
      return false
    }
    return result.memberId != null
  }
}
