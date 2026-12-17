import { ActivityMemberView as ActivityMemberViewModel, CourseMemberRoles } from '@platon/feature/course/common'
import { ViewColumn, ViewEntity } from 'typeorm'

/**
 * One row per activity and person who is a member, in person, of its course, whatever their role:
 * who the course page may list the activity to. Group rows of the course are left out.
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
