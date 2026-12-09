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
