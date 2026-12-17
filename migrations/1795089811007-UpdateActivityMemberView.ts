import { MigrationInterface, QueryRunner } from 'typeorm'

const NEW_ACTIVITY_MEMBER_VIEW = `
  SELECT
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
  WHERE cm.user_id IS NOT NULL
`

// The view as the previous migrations left it, restored by `down`.
const OLD_ACTIVITY_MEMBER_VIEW = `
  -- Define a Common Table Expression (CTE) to select activity users
  WITH activity_users AS (
    SELECT
      DISTINCT ON (member_id)
      u.id,
      u.username,
      u.first_name,
      u.last_name,
      u.email,
      u.role,
      course_member.course_id,
      course.name as course_name,
      activity_member.activity_id,
      activity.source->'variables'->>'title' as activity_name,
      activity_member.id as member_id
    FROM "CourseMembers" course_member

    -- INNER JOIN with Courses to get course details
    INNER JOIN "Courses" course
      ON course.id = course_member.course_id

    -- INNER JOIN with Activities to get activity details
    INNER JOIN "Activities" activity
      ON activity.course_id = course_member.course_id

    -- LEFT JOIN with ActivityMembers to get activity-specific memberships
    LEFT JOIN "ActivityMembers" activity_member
      ON course_member.id = activity_member.member_id

    -- LEFT JOIN with UserGroupsUsers to account for group-based memberships
    LEFT JOIN "UserGroupsUsers" gp
      ON gp.group_id = course_member.group_id

    -- INNER JOIN with Users to get user details
    INNER JOIN "Users" u
      ON u.id = activity_member.user_id
      OR u.id = course_member.user_id
      OR (
        activity_member.user_id IS NULL
        AND u.id = gp.user_id
      )

    -- Filter for rows with a specific activity_id
    WHERE activity_member.activity_id IS NOT NULL
  ),

  -- Define another CTE to select course users as a fallback
  fallback_course_users AS (
    SELECT
      DISTINCT ON (u.id, activity.id)
      u.id,
      u.username,
      u.first_name,
      u.last_name,
      u.email,
      u.role,
      course_member.course_id,
      course.name as course_name,
      activity.id,
      activity.source->'variables'->>'title' as activity_name,
      NULL::uuid as member_id
    FROM "CourseMembers" course_member

    -- INNER JOIN with Courses to get course details
    INNER JOIN "Courses" course
      ON course.id = course_member.course_id

    -- INNER JOIN with Activities to get activity details
    INNER JOIN "Activities" activity
      ON activity.course_id = course_member.course_id

    -- LEFT JOIN with UserGroupsUsers to account for group-based memberships
    LEFT JOIN "UserGroupsUsers" gp
      ON gp.group_id = course_member.group_id

    -- INNER JOIN with Users to get user details
    INNER JOIN "Users" u
      ON u.id = course_member.user_id
      OR u.id = gp.user_id

    WHERE (
      SELECT id
      FROM "ActivityMembers" activity_member
      WHERE activity_member.activity_id = activity.id
      LIMIT 1
    ) IS NULL

    -- ORDER BY to resolve which activity_id should be selected when there are multiple
    ORDER BY u.id, activity.id
  )

  -- Select all rows from the 'activity_users' CTE
  (
    SELECT * FROM activity_users au

    -- Combine the results from 'activity_users' with the results from 'fallback_course_users'
    UNION ALL

    -- Select rows from the 'fallback_course_users' CTE only if there are no rows in 'activity_users'
    SELECT * FROM fallback_course_users
  )
`

export class UpdateActivityMemberView1795089811007
  implements MigrationInterface
{
  name = 'UpdateActivityMemberView1795089811007'

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DELETE FROM "typeorm_metadata"
       WHERE "type" = $1 AND "name" = $2 AND "schema" = $3`,
      ['VIEW', 'ActivityMemberView', 'public']
    )

    await queryRunner.query(`DROP VIEW "ActivityMemberView"`)

    await queryRunner.query(`
      CREATE VIEW "ActivityMemberView" AS
      ${NEW_ACTIVITY_MEMBER_VIEW}
    `)

    await queryRunner.query(
      `INSERT INTO "typeorm_metadata"
       ("database", "schema", "table", "type", "name", "value")
       VALUES (DEFAULT, $1, DEFAULT, $2, $3, $4)`,
      ['public', 'VIEW', 'ActivityMemberView', NEW_ACTIVITY_MEMBER_VIEW]
    )
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DELETE FROM "typeorm_metadata"
       WHERE "type" = $1 AND "name" = $2 AND "schema" = $3`,
      ['VIEW', 'ActivityMemberView', 'public']
    )

    await queryRunner.query(`DROP VIEW "ActivityMemberView"`)

    await queryRunner.query(`
      CREATE VIEW "ActivityMemberView" AS
      ${OLD_ACTIVITY_MEMBER_VIEW}
    `)

    await queryRunner.query(
      `INSERT INTO "typeorm_metadata"
       ("database", "schema", "table", "type", "name", "value")
       VALUES (DEFAULT, $1, DEFAULT, $2, $3, $4)`,
      ['public', 'VIEW', 'ActivityMemberView', OLD_ACTIVITY_MEMBER_VIEW]
    )
  }
}