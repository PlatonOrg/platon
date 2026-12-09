import { COURSE_SIGNAL_NOTIFICATIONS, courseNotificationGroup } from './notification.model'

describe('courseNotificationGroup', () => {
  const group = (type: string, ids: object = {}) =>
    courseNotificationGroup({ type, courseId: 'c1', activityId: 'a1', ...ids })

  it('groups the notifications of one fact about one thing', () => {
    expect(group('COURSE-MEMBER-CREATION')).toBe('COURSE-MEMBER-CREATION:c1')
    expect(group('ACTIVITY-MEMBER-CREATION')).toBe('ACTIVITY-MEMBER-CREATION:a1')
    expect(group('CORRECTION-PENDING')).toBe('CORRECTION-PENDING:a1')
    expect(group('CORRECTION-AVAILABLE')).toBe('CORRECTION-AVAILABLE:a1')
    expect(group('ACTIVITY-CLOSED')).toBe('ACTIVITY-CLOSED:a1')
    expect(group('RESOURCE-MOVED-BY-ADMIN', { resourceId: 'r1' })).toBe('RESOURCE-MOVED-BY-ADMIN:r1')
  })

  it('tells two activities apart', () => {
    expect(group('CORRECTION-PENDING')).not.toBe(group('CORRECTION-PENDING', { activityId: 'a2' }))
  })

  it('gives no group to a notification without the id of what it is about', () => {
    expect(group('COURSE-MEMBER-CREATION', { courseId: undefined })).toBeUndefined()
    expect(group('CORRECTION-PENDING', { activityId: undefined })).toBeUndefined()
    expect(group('CORRECTOR-REMOVED', { activityId: null })).toBeUndefined()
    expect(group('RESOURCE-MOVED-BY-ADMIN')).toBeUndefined()
  })

  it('groups a corrector named and removed', () => {
    expect(group('CORRECTOR-CREATED')).toBe('CORRECTOR:a1')
    expect(group('CORRECTOR-REMOVED')).toBe('CORRECTOR:a1')
  })

  it('leaves alone the signals and the notifications it does not know', () => {
    expect(COURSE_SIGNAL_NOTIFICATIONS).toEqual([
      'EXERCISE-CHANGES',
      'MODERATION-ACTIVITY-CHANGES',
      'SESSION-STATE-CHANGES',
    ])
    COURSE_SIGNAL_NOTIFICATIONS.forEach((type) => expect(group(type)).toBeUndefined())
    expect(group('RESOURCE-INVITATION')).toBeUndefined()
  })
})
