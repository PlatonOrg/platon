import { Notification, notificationGroup, withArrivals } from './notification.model'

const at = new Date('2026-10-09T12:00:00.000Z')

const notification = (id: string, groupId?: string | null): Notification => ({
  id,
  userId: 'me',
  createdAt: at,
  updatedAt: at,
  data: {},
  groupId,
})

const ids = (notifications: Notification[]) => notifications.map(({ id }) => id)

describe('withArrivals', () => {
  it('puts the notifications that arrive first', () => {
    const list = [notification('n1', 'A'), notification('n2', 'B')]

    expect(ids(withArrivals(list, [notification('n4', 'D'), notification('n3', 'C')]))).toEqual([
      'n4',
      'n3',
      'n1',
      'n2',
    ])
  })

  it('takes away the earlier notification of their group', () => {
    const list = [notification('n1', 'A'), notification('n2', 'B')]

    expect(ids(withArrivals(list, [notification('n3', 'B')]))).toEqual(['n3', 'n1'])
  })

  it('keeps the notifications without a group', () => {
    const list = [notification('n1', null), notification('n2')]

    expect(ids(withArrivals(list, [notification('n3', null), notification('n4')]))).toEqual(['n3', 'n4', 'n1', 'n2'])
  })
})

describe('notificationGroup', () => {
  it('joins the fact and the ids of what it is about', () => {
    expect(notificationGroup('RESOURCE-MEMBER', 'r1', 'u1')).toBe('RESOURCE-MEMBER:r1:u1')
  })

  it('gives no group when an id is missing', () => {
    expect(notificationGroup('CORRECTION-PENDING', undefined)).toBeUndefined()
    expect(notificationGroup('RESOURCE-MEMBER', 'r1', null)).toBeUndefined()
  })
})
