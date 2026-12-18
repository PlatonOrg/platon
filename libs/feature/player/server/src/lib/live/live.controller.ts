import { Body, Controller, Get, HttpCode, MessageEvent, Post, Req, Sse } from '@nestjs/common'
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger'
import { ItemResponse } from '@platon/core/common'
import { IRequest, UUIDParam, eventStream } from '@platon/core/server'
import { ExercisePlayer } from '@platon/feature/player/common'
import { Observable } from 'rxjs'
import { LiveSessionInfoDTO, LiveSnapshotDTO } from './live.dto'
import { PlayerLiveService } from './live.service'

/**
 * The live view of an activity session: the student's player listens to whether someone watches and
 * sends what it shows; who may change the activity watches it.
 */
@ApiBearerAuth()
@Controller('player/live')
@ApiTags('Players')
export class PlayerLiveController {
  constructor(private readonly service: PlayerLiveService) {}

  /** For the student's player: whether someone watches, at once then at each change. */
  @Sse(':activitySessionId/student/stream')
  async student(
    @Req() req: IRequest,
    @UUIDParam('activitySessionId') activitySessionId: string
  ): Promise<Observable<MessageEvent>> {
    await this.service.ensureOwner(activitySessionId, req.user)
    return eventStream(req, this.service.studentEvents(activitySessionId))
  }

  /** From the student's player, while someone watches: what it shows. */
  @Post(':activitySessionId/snapshot')
  @HttpCode(204)
  async snapshot(
    @Req() req: IRequest,
    @UUIDParam('activitySessionId') activitySessionId: string,
    @Body() snapshot: LiveSnapshotDTO
  ): Promise<void> {
    await this.service.ensureOwner(activitySessionId, req.user)
    await this.service.publishSnapshot(activitySessionId, { exercises: snapshot.exercises })
  }

  @Get(':activitySessionId')
  async info(
    @Req() req: IRequest,
    @UUIDParam('activitySessionId') activitySessionId: string
  ): Promise<ItemResponse<LiveSessionInfoDTO>> {
    return new ItemResponse({ resource: await this.service.info(activitySessionId, req) })
  }

  @Get(':activitySessionId/exercises/:exerciseSessionId')
  async exercise(
    @Req() req: IRequest,
    @UUIDParam('activitySessionId') activitySessionId: string,
    @UUIDParam('exerciseSessionId') exerciseSessionId: string
  ): Promise<ItemResponse<ExercisePlayer>> {
    await this.service.info(activitySessionId, req)
    return new ItemResponse({ resource: await this.service.exercise(activitySessionId, exerciseSessionId) })
  }

  /** For a watcher: what the student's player shows, each time it changes, and when it leaves. */
  @Sse(':activitySessionId/watch/stream')
  async watch(
    @Req() req: IRequest,
    @UUIDParam('activitySessionId') activitySessionId: string
  ): Promise<Observable<MessageEvent>> {
    await this.service.info(activitySessionId, req)
    return eventStream(req, this.service.watchEvents(activitySessionId))
  }
}
