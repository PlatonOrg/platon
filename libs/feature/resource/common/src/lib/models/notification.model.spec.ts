import { resourceNotificationGroup } from './notification.model'

describe('resourceNotificationGroup', () => {
  const event = (type: string, data: object = {}) =>
    resourceNotificationGroup({
      type: 'RESOURCE-EVENT',
      eventInfo: { type, resourceId: 'circle', actorId: 'u1', data },
    })

  it('groups the invitations to one resource', () => {
    expect(resourceNotificationGroup({ type: 'RESOURCE-INVITATION', resourceId: 'r1' })).toBe('RESOURCE-INVITATION:r1')
  })

  it('groups the arrival and the departure of one member, whoever added them', () => {
    expect(event('MEMBER_CREATE', { userId: 'u2' })).toBe('RESOURCE-MEMBER:circle:u2')
    expect(event('MEMBER_REMOVE')).toBe('RESOURCE-MEMBER:circle:u1')
  })

  it('gives no group to a notification without the id of what it is about', () => {
    expect(resourceNotificationGroup({ type: 'RESOURCE-INVITATION' })).toBeUndefined()
    expect(event('MEMBER_CREATE')).toBeUndefined()
    expect(
      resourceNotificationGroup({ type: 'RESOURCE-EVENT', eventInfo: { type: 'RESOURCE_STATUS_CHANGE', data: {} } })
    ).toBeUndefined()
  })

  it('groups the changes of status of one resource', () => {
    expect(event('RESOURCE_STATUS_CHANGE')).toBe('RESOURCE-STATUS:circle')
  })

  it('leaves alone the resources created in one circle', () => {
    expect(event('RESOURCE_CREATE', { resourceId: 'r1' })).toBeUndefined()
  })

  it('leaves alone the notifications it does not know', () => {
    expect(resourceNotificationGroup({ type: 'COURSE-MEMBER-CREATION', courseId: 'c1' })).toBeUndefined()
  })
})
