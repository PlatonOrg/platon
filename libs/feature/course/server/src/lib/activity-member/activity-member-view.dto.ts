import { ApiProperty } from '@nestjs/swagger'
import { BaseDTO } from '@platon/core/server'
import { CourseMemberRoles } from '@platon/feature/course/common'
import { IsUUID, IsString, IsEmail, IsOptional, IsEnum } from 'class-validator'

export class ActivityMemberViewDTO extends BaseDTO {
  @IsUUID()
  @ApiProperty()
  readonly activityId!: string

  @IsUUID()
  @ApiProperty()
  readonly courseId!: string

  @IsString()
  readonly activityName!: string

  @IsString()
  readonly courseName!: string

  @IsString()
  readonly username!: string

  @IsString()
  readonly firstName!: string

  @IsString()
  readonly lastName!: string

  @IsEmail()
  readonly email!: string

  @IsEnum(CourseMemberRoles)
  readonly role!: CourseMemberRoles
}
