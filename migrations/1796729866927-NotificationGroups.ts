import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * The group of a notification. The ones already sent get theirs, as `courseNotificationGroup` and
 * `resourceNotificationGroup` give it; a type neither knows keeps none.
 */
export class NotificationGroups1796729866927 implements MigrationInterface {
    name = 'NotificationGroups1796729866927'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "Notifications" ADD "group_id" character varying`);
        await queryRunner.query(`
            UPDATE "Notifications" SET "group_id" = CASE
                WHEN "data"->>'type' = 'COURSE-MEMBER-CREATION'
                    THEN 'COURSE-MEMBER-CREATION:' || ("data"->>'courseId')
                WHEN "data"->>'type' IN ('ACTIVITY-MEMBER-CREATION', 'CORRECTION-PENDING', 'CORRECTION-AVAILABLE', 'ACTIVITY-CLOSED')
                    THEN ("data"->>'type') || ':' || ("data"->>'activityId')
                WHEN "data"->>'type' IN ('CORRECTOR-CREATED', 'CORRECTOR-REMOVED')
                    THEN 'CORRECTOR:' || ("data"->>'activityId')
                WHEN "data"->>'type' IN ('RESOURCE-MOVED-BY-ADMIN', 'RESOURCE-INVITATION')
                    THEN ("data"->>'type') || ':' || ("data"->>'resourceId')
                WHEN "data"->>'type' = 'RESOURCE-EVENT' THEN CASE "data"#>>'{eventInfo,type}'
                    WHEN 'MEMBER_CREATE'
                        THEN 'RESOURCE-MEMBER:' || ("data"#>>'{eventInfo,resourceId}') || ':' || ("data"#>>'{eventInfo,data,userId}')
                    WHEN 'MEMBER_REMOVE'
                        THEN 'RESOURCE-MEMBER:' || ("data"#>>'{eventInfo,resourceId}') || ':' || ("data"#>>'{eventInfo,actorId}')
                    WHEN 'RESOURCE_STATUS_CHANGE'
                        THEN 'RESOURCE-STATUS:' || ("data"#>>'{eventInfo,resourceId}')
                END
            END
        `);
        await queryRunner.query(`CREATE INDEX "Notifications_user_id_group_id_created_at_idx" ON "Notifications" ("user_id", "group_id", "created_at") `);
        await queryRunner.query(`CREATE INDEX "Notifications_user_id_created_at_idx" ON "Notifications" ("user_id", "created_at") `);
        await queryRunner.query(`DROP INDEX "public"."Notifications_user_id_idx"`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE INDEX "Notifications_user_id_idx" ON "Notifications" ("user_id") `);
        await queryRunner.query(`DROP INDEX "public"."Notifications_user_id_created_at_idx"`);
        await queryRunner.query(`DROP INDEX "public"."Notifications_user_id_group_id_created_at_idx"`);
        await queryRunner.query(`ALTER TABLE "Notifications" DROP COLUMN "group_id"`);
    }

}
