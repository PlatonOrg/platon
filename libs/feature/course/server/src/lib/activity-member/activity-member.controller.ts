import { Controller, Get, Req } from '@nestjs/common'
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger'
import { ListResponse, UserRoles } from '@platon/core/common'
import { IRequest, Mapper, Roles, UUIDParam } from '@platon/core/server'
import { ActivityMemberService } from './activity-member.service'
import { ActivityMemberViewDTO } from './activity-member-view.dto'
import { CoursePermissionsService } from '../permissions/permissions.service'

@ApiBearerAuth()
@Controller('activities/:activityId/members')
@ApiTags('Courses')
export class ActivityMemberController {
  constructor(
    private readonly activityMemberService: ActivityMemberService,
    private readonly permissionsService: CoursePermissionsService
  ) {}

  @Roles(UserRoles.teacher, UserRoles.admin)
  @Get()
  async search(
    @Req() req: IRequest,
    @UUIDParam('activityId') activityId: string
  ): Promise<ListResponse<ActivityMemberViewDTO>> {
    await this.permissionsService.ensureActivityWritePermission(activityId, req)
    const [items, total] = await this.activityMemberService.search(activityId)
    return new ListResponse({
      total,
      resources: Mapper.mapAll(items, ActivityMemberViewDTO),
    })
  }
}
