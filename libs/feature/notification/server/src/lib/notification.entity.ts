import { BaseEntity, UserEntity } from '@platon/core/server'
import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm'

@Entity('Notifications')
@Index('Notifications_user_id_created_at_idx', ['userId', 'createdAt'])
@Index('Notifications_user_id_group_id_created_at_idx', ['userId', 'groupId', 'createdAt'])
export class NotificationEntity extends BaseEntity {
  @Column({ name: 'user_id' })
  userId!: string

  @ManyToOne(() => UserEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: UserEntity

  @Index('Notifications_read_at_idx')
  @Column({ name: 'read_at', nullable: true, type: 'timestamp with time zone' })
  readAt?: Date | null

  @Column({ type: 'jsonb' })
  data!: Record<string, unknown>

  /** Of the notifications of a person that share it, only the latest shows. */
  @Column({ name: 'group_id', nullable: true, type: 'varchar' })
  groupId?: string | null
}
