import { Controller, Get, Query, Req } from '@nestjs/common'
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger'
import { ListResponse } from '@platon/core/common'
import { IRequest, Mapper, toNumber, UUIDParam } from '@platon/core/server'
import { CoursePermissionsService } from '@platon/feature/course/server'
import { ActivityLeaderboardEntryDTO, CourseLeaderboardEntryDTO } from './leaderboard.dto'
import { LeaderboardService } from './leaderboard.service'

@ApiBearerAuth()
@Controller('results/leaderboard')
@ApiTags('Results')
export class LeaderboardController {
  constructor(
    private readonly service: LeaderboardService,
    private readonly permissionsService: CoursePermissionsService
  ) {}

  @Get('courses/:id')
  async ofCourse(
    @Req() req: IRequest,
    @UUIDParam('id') id: string,
    @Query('limit', { transform: (value: string) => toNumber(value) }) limit?: number
  ): Promise<ListResponse<CourseLeaderboardEntryDTO>> {
    await this.permissionsService.ensureCourseReadPermission(id, req)
    const entries = await this.service.ofCourse(id, limit)

    return new ListResponse({
      resources: Mapper.mapAll(entries, CourseLeaderboardEntryDTO),
      total: entries.length,
    })
  }

  @Get('activities/:id')
  async ofActivity(
    @Req() req: IRequest,
    @UUIDParam('id') id: string,
    @Query('limit', { transform: (value: string) => toNumber(value) })
    limit?: number
  ): Promise<ListResponse<ActivityLeaderboardEntryDTO>> {
    await this.permissionsService.ensureActivityReadPermission(id, req)
    const entries = await this.service.ofActivity(id, limit)

    return new ListResponse({
      resources: Mapper.mapAll(entries, ActivityLeaderboardEntryDTO),
      total: entries.length,
    })
  }
}
