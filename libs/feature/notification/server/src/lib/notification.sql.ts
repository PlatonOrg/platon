/** Keeps a notification only when no later one of the same group has reached the same person. */
export const LATEST_OF_GROUP = `NOT EXISTS (
  SELECT 1 FROM "Notifications" later
  WHERE later.user_id = notification.user_id
    AND later.group_id = notification.group_id
    AND (later.created_at, later.id) > (notification.created_at, notification.id)
)`

/**
 * The notifications `:ids` of the person `:userId`, with the earlier ones of their groups: hidden behind
 * the one the person acts on, they would come back into view once it is gone. A later one stays out: the
 * person has not seen it yet.
 */
export const WITH_EARLIER_OF_GROUP = `(
  "Notifications".id IN (:...ids)
  OR EXISTS (
    SELECT 1 FROM "Notifications" target
    WHERE target.user_id = :userId
      AND target.id IN (:...ids)
      AND target.group_id = "Notifications".group_id
      AND target.created_at >= "Notifications".created_at
  )
)`

/** Older than what is kept. */
export const EXPIRED = `created_at < now() - interval '1 year'`
