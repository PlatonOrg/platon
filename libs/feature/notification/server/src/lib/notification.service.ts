import { DiscoveryService } from '@golevelup/nestjs-discovery'
import { Injectable, Logger } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { DeleteWhereExpression, PubSubService, buildDeleteQuery } from '@platon/core/server'
import { Notification, NotificationChange, NotificationFilters } from '@platon/feature/notification/common'
import { Observable, concatMap, filter, startWith } from 'rxjs'
import { EntityManager, IsNull, Repository, SelectQueryBuilder } from 'typeorm'
import { NotificationEntity } from './notification.entity'
import { NOTIFICATION_EXTRA_DATA, NotificationExtraDataProvider } from './notification.provider'
import { ON_CHANGE_NOTIFICATIONS, OnChangeNotificationsPayload } from './notification.pubsub'
import { EXPIRED, LATEST_OF_GROUP, WITH_EARLIER_OF_GROUP } from './notification.sql'

/** The group of a notification, from its data; none for one that stands alone. */
export type NotificationGroup = (data: object) => string | undefined

@Injectable()
export class NotificationService {
  protected readonly logger = new Logger(NotificationService.name)
  private readonly extraDataProviders: NotificationExtraDataProvider[] = []
  private readonly signals = new Set<string>()
  private readonly groups: NotificationGroup[] = []

  constructor(
    @InjectRepository(NotificationEntity)
    private readonly repository: Repository<NotificationEntity>,
    private readonly discovery: DiscoveryService,
    private readonly pubSubService: PubSubService
  ) {}

  async init(): Promise<void> {
    const providers = await this.discovery.providersWithMetaAtKey(NOTIFICATION_EXTRA_DATA)
    for (const provider of providers) {
      this.logger.log(`Registering notification extra data provider ${provider.discoveredClass.name}`)
      this.extraDataProviders.push(provider.discoveredClass.instance as NotificationExtraDataProvider)
    }
  }

  /**
   * Declares notification types that drive a screen rather than inform a person. They never count as
   * unread; the list keeps them for the screens that read them, unless `excludeSignals` asks
   * otherwise.
   * @param types The `data.type` values of these notifications.
   */
  declareSignals(...types: string[]): void {
    types.forEach((type) => this.signals.add(type))
  }

  isSignal(notification: Notification<Record<string, unknown>>): boolean {
    return this.signals.has(String(notification.data['type']))
  }

  /**
   * Declares how a library groups the notifications it sends: of the notifications of one group, a
   * person only sees, and counts as unread, the latest.
   * @param group Gives the group of a notification of the library, nothing for any other.
   */
  declareGroups(group: NotificationGroup): void {
    this.groups.push(group)
  }

  async sendToUser<T extends object>(
    userId: string,
    data: T,
    entityManager?: EntityManager
  ): Promise<NotificationEntity> {
    const groupId = this.groupOf(data)
    const newNotification = entityManager
      ? await entityManager.save(entityManager.create(NotificationEntity, { userId, data, groupId }))
      : await this.repository.save(this.repository.create({ userId, data, groupId }))

    this.logger.log(`Sending notification to user ${userId}: ${newNotification.data['type']}`)

    this.notifyUserAboutChanges(userId, { newNotification })

    return newNotification
  }

  async sendToAllUsers<T extends object>(users: string[], data: T, entityManager?: EntityManager): Promise<void> {
    await Promise.all(
      users.map((userId) => {
        return this.sendToUser(userId, data, entityManager)
      })
    )
  }

  async ofUser(userId: string, filters: NotificationFilters = {}): Promise<[NotificationEntity[], number]> {
    const query = this.whereOf(userId, filters).orderBy('created_at', 'DESC')

    if (filters.offset) {
      query.offset(filters.offset)
    }

    if (filters.limit) {
      query.limit(filters.limit)
    }

    return query.getManyAndCount()
  }

  /** Marks notifications as read, with the earlier ones of their groups. */
  async markAsRead(userId: string, ids: string[]): Promise<void> {
    if (!ids.length) return

    await this.repository
      .createQueryBuilder()
      .update()
      .set({ readAt: new Date() })
      .where('user_id = :userId', { userId })
      .andWhere('read_at IS NULL')
      .andWhere(WITH_EARLIER_OF_GROUP, { ids })
      .execute()

    this.notifyUserAboutChanges(userId)
  }

  async markAllAsRead(userId: string): Promise<void> {
    await this.repository.update(
      {
        userId,
        readAt: IsNull(),
      },
      { readAt: new Date() }
    )
    this.notifyUserAboutChanges(userId)
  }

  /** Deletes notifications, with the earlier ones of their groups; gives the number of rows deleted. */
  async delete(userId: string, ids: string[]): Promise<number> {
    if (!ids.length) return 0

    const result = await this.repository
      .createQueryBuilder()
      .delete()
      .from(NotificationEntity)
      .where('user_id = :userId', { userId })
      .andWhere(WITH_EARLIER_OF_GROUP, { ids })
      .execute()

    const affected = result.affected || 0
    if (affected) {
      this.notifyUserAboutChanges(userId)
    }

    return affected
  }

  async deleteAll(userId: string): Promise<number> {
    const result = await this.repository.delete({ userId })

    const affected = result.affected || 0
    if (affected) {
      this.notifyUserAboutChanges(userId)
    }

    return affected
  }

  async deleteWhere(userId: string, ...expressions: DeleteWhereExpression<NotificationEntity>[]): Promise<number> {
    const query = buildDeleteQuery(
      this.repository.createQueryBuilder().delete().from(NotificationEntity),

      (qb) => qb.where('user_id = :userId', { userId }),
      ...expressions
    )

    const result = await query.execute()
    const affected = result.affected || 0
    if (affected) {
      this.notifyUserAboutChanges(userId)
    }

    return affected
  }

  /** Deletes the notifications of everyone older than what is kept; gives their number. */
  async deleteExpired(): Promise<number> {
    const result = await this.repository.createQueryBuilder().delete().from(NotificationEntity).where(EXPIRED).execute()
    return result.affected || 0
  }

  /** The unread notifications of the person, one per group, signals left out. */
  async unreadCount(userId: string): Promise<number> {
    return this.whereOf(userId, { unread: true, excludeSignals: true }).getCount()
  }

  /** The rows of the person a filter keeps: the list and the unread count select them the same way. */
  private whereOf(
    userId: string,
    { unread, excludeSignals }: Pick<NotificationFilters, 'unread' | 'excludeSignals'>
  ): SelectQueryBuilder<NotificationEntity> {
    const query = this.repository
      .createQueryBuilder('notification')
      .where('user_id = :userId', { userId })
      .andWhere(LATEST_OF_GROUP)
    if (unread) {
      query.andWhere('read_at IS NULL')
    }
    if (excludeSignals && this.signals.size) {
      query.andWhere(`COALESCE(data->>'type', '') NOT IN (:...signals)`, { signals: [...this.signals] })
    }
    return query
  }

  /**
   * The changes of the notifications of the person, wherever they happen in the API: the unread
   * count, read again after each one, and the notification that has just arrived, if any. The count
   * comes first, as soon as the observable is subscribed. The notification has crossed Redis as JSON:
   * its dates are strings.
   */
  changesOf(userId: string): Observable<NotificationChange<Record<string, unknown>>> {
    return this.pubSubService.observe<OnChangeNotificationsPayload>(ON_CHANGE_NOTIFICATIONS).pipe(
      filter((payload) => payload.userId === userId),
      startWith<Partial<OnChangeNotificationsPayload>>({}),
      concatMap(async ({ newNotification }) => {
        const unreadCount = await this.unreadCount(userId)
        return newNotification ? { unreadCount, notification: newNotification } : { unreadCount }
      })
    )
  }

  async withExtraData(
    notification: Notification<Record<string, unknown>>
  ): Promise<Record<string, unknown> | undefined> {
    for (const provider of this.extraDataProviders) {
      if (provider.match(notification.data)) {
        return provider.provide(notification.data)
      }
    }
    return undefined
  }

  private groupOf(data: object): string | undefined {
    for (const group of this.groups) {
      const groupId = group(data)
      if (groupId) return groupId
    }
    return undefined
  }

  private notifyUserAboutChanges(userId: string, changes?: Partial<OnChangeNotificationsPayload>): void {
    this.pubSubService
      .publish<OnChangeNotificationsPayload>(ON_CHANGE_NOTIFICATIONS, {
        userId,
        ...changes,
      })
      .catch(this.logger.error.bind(this.logger))
  }
}
