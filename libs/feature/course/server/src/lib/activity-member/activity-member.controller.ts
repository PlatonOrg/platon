import { Body, Controller, Delete, Get, Post, Put, Req } from '@nestjs/common'
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger'
import {
  ForbiddenResponse,
  ItemResponse,
  ListResponse,
  NoContentResponse,
  NotFoundResponse,
  UserRoles,
} from '@platon/core/common'
import { IRequest, Mapper, Roles, UUIDParam } from '@platon/core/server'
import { ActivityService } from '../activity/activity.service'
import { ActivityMemberDTO, CreateActivityMemberDTO } from './activity-member.dto'
import { ActivityMemberService } from './activity-member.service'
import { CourseMemberService } from '../course-member/course-member.service'
import { ActivityMemberViewDTO } from './activity-member-view.dto'

@ApiBearerAuth()
@Controller('activities/:activityId/members')
@ApiTags('Courses')
export class ActivityMemberController {
  constructor(
    private readonly activityService: ActivityService,
    private readonly activityMemberService: ActivityMemberService,
    private readonly courseMemberService: CourseMemberService
  ) {}

  @Get()
  async search(@UUIDParam('activityId') activityId: string): Promise<ListResponse<ActivityMemberViewDTO>> {
    const [items, total] = await this.activityMemberService.search(activityId)
    return new ListResponse({
      total,
      resources: Mapper.mapAll(items, ActivityMemberViewDTO),
    })
  }
}
