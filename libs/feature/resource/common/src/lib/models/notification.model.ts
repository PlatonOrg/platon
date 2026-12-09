import { notificationGroup } from '@platon/feature/notification/common'
import { ResourceEventTypes } from '../enums/resource-event-types'
import { ResourceTypes } from '../enums/resource-types'
import { ResourceEvent, ResourceEventData, ResourceMemberCreateEventData } from './event.model'

export const RESOURCE_EVENT_NOTIFICATION = 'RESOURCE-EVENT' as const
export interface ResourceEventNotification {
  type: typeof RESOURCE_EVENT_NOTIFICATION
  eventInfo: ResourceEvent<ResourceEventData>
}

export const RESOURCE_INVITATION_NOTIFICATION = 'RESOURCE-INVITATION' as const
export interface ResourceInvitationNotification {
  type: typeof RESOURCE_INVITATION_NOTIFICATION
  inviterId: string
  inviteeId: string
  inviterName: string
  inviteeName: string

  invitationId: string
  resourceId: string
  resourceName: string
  resourceType: ResourceTypes

  // extra dynamic data defined by ResourceInvitationExtraDataProvider
  expired?: boolean
}

const resourceEventGroup = ({ type, resourceId, actorId, data }: ResourceEvent<ResourceEventData>) => {
  switch (type) {
    case ResourceEventTypes.MEMBER_CREATE:
      return notificationGroup('RESOURCE-MEMBER', resourceId, (data as ResourceMemberCreateEventData)?.userId)
    case ResourceEventTypes.MEMBER_REMOVE:
      return notificationGroup('RESOURCE-MEMBER', resourceId, actorId)
    case ResourceEventTypes.RESOURCE_STATUS_CHANGE:
      return notificationGroup('RESOURCE-STATUS', resourceId)
    default:
      return undefined
  }
}

/**
 * The group of a notification of resources: the fact it states and what it is about, so that a person
 * only sees the latest. Joining and leaving a resource are one fact that changes. The creation of a
 * resource has none: it happens once.
 */
export const resourceNotificationGroup = (data: object): string | undefined => {
  const notification = data as ResourceEventNotification | ResourceInvitationNotification
  switch (notification.type) {
    case RESOURCE_INVITATION_NOTIFICATION:
      return notificationGroup(notification.type, notification.resourceId)
    case RESOURCE_EVENT_NOTIFICATION:
      return resourceEventGroup(notification.eventInfo)
    default:
      return undefined
  }
}
