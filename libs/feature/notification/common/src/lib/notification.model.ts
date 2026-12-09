export interface Notification<TData = unknown> {
  id: string
  userId: string
  createdAt: Date
  updatedAt: Date
  readAt?: Date | null
  data: TData
  /** Of the notifications of a person that share it, only the latest shows. */
  groupId?: string | null
  /** Drives a screen: a person never reads it. */
  signal?: boolean
}

/**
 * The group of a notification: the fact it states and the ids of what it is about. None when an id is
 * missing, so that notifications about things nobody can tell apart never hide each other.
 */
export const notificationGroup = (fact: string, ...ids: unknown[]): string | undefined =>
  ids.some((id) => id === undefined || id === null) ? undefined : [fact, ...ids].join(':')

/**
 * The notifications of a list with the ones that have just arrived first: each takes the place of the
 * earlier one of its group.
 */
export const withArrivals = (notifications: Notification[], arrivals: Notification[]): Notification[] => {
  const groups = new Set(arrivals.map((arrival) => arrival.groupId).filter(Boolean))
  return [...arrivals, ...notifications.filter((item) => !groups.has(item.groupId))]
}

/** A change in the notifications of a person, sent live: the unread count, and the notification that has just arrived, if any. */
export interface NotificationChange<TData = unknown> {
  readonly unreadCount: number
  readonly notification?: Notification<TData>
}

export interface NotificationFilters {
  readonly unread?: boolean
  /** Leaves out the signals: notifications that drive a screen and that a person never reads. */
  readonly excludeSignals?: boolean
  readonly offset?: number
  readonly limit?: number
}
