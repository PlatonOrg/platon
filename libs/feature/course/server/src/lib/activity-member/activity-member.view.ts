import { ActivityMemberView as ActivityMemberViewModel, CourseMemberRoles } from '@platon/feature/course/common'
import { ViewColumn, ViewEntity } from 'typeorm'

/**
 * ActivityMemberView represents a database view combines activity users
 * and course users. This view is built using two Common Table Expressions (CTEs)
 * - activity_users: Selects users who are specifically linked to an activity
 * - fallback_course_users: Selects users who are linked to a course, used as a fallback
 *
 * The view combines the results of both CTEs using a UNION ALL statement, prioritizing
 * the activity users and falling back to the course users if there are no activity users.
 */
@ViewEntity({
  name: 'ActivityMemberView',
  expression: `  SELECT
    u.id,
    u.username,
    u.first_name,
    u.last_name,
    u.email,
    cm.role,
    cm.course_id,
    course.name AS course_name,
    activity.id AS activity_id,
    activity.source->'variables'->>'title' AS activity_name
  FROM "CourseMembers" cm
  INNER JOIN "Courses" course
    ON course.id = cm.course_id
  INNER JOIN "Activities" activity
    ON activity.course_id = cm.course_id
  INNER JOIN "Users" u
    ON u.id = cm.user_id
  WHERE cm.user_id IS NOT NULL`,
})
export class ActivityMemberView implements ActivityMemberViewModel {
  @ViewColumn()
  id!: string

  @ViewColumn()
  username!: string

  @ViewColumn({ name: 'first_name' })
  firstName!: string

  @ViewColumn({ name: 'last_name' })
  lastName!: string

  @ViewColumn()
  email!: string

  @ViewColumn()
  role!: CourseMemberRoles

  @ViewColumn({ name: 'course_id' })
  courseId!: string

  @ViewColumn({ name: 'course_name' })
  courseName!: string

  @ViewColumn({ name: 'activity_id' })
  activityId!: string

  @ViewColumn({ name: 'activity_name' })
  activityName!: string
}
