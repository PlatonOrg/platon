import { ApiProperty } from '@nestjs/swagger'
import { LIVE_SNAPSHOT_MAX_EXERCISES, LiveExercise, LiveSessionInfo, LiveSnapshot } from '@platon/feature/player/common'
import { Type } from 'class-transformer'
import { ArrayMaxSize, IsArray, IsObject, IsString, IsUUID, MaxLength, ValidateNested } from 'class-validator'

export class LiveExerciseDTO implements LiveExercise {
  @IsUUID()
  @ApiProperty()
  readonly sessionId!: string

  @IsString()
  @MaxLength(32)
  @ApiProperty()
  readonly revision!: string

  @IsObject()
  @ApiProperty()
  readonly answers!: Record<string, unknown>
}

export class LiveSnapshotDTO implements LiveSnapshot {
  @IsArray()
  @ArrayMaxSize(LIVE_SNAPSHOT_MAX_EXERCISES)
  @ValidateNested({ each: true })
  @Type(() => LiveExerciseDTO)
  @ApiProperty({ type: () => [LiveExerciseDTO] })
  readonly exercises!: LiveExerciseDTO[]
}

export class LiveSessionInfoDTO implements LiveSessionInfo {
  @ApiProperty()
  readonly activitySessionId!: string

  @ApiProperty()
  readonly activityId!: string

  @ApiProperty()
  readonly courseId!: string

  @ApiProperty()
  readonly userId!: string

  @ApiProperty()
  readonly activityTitle!: string
}
