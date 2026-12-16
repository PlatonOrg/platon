import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Drops the people named on an activity: who may play an activity is decided by its restrictions
 * only. The rows left are not converted. `down` recreates the empty table as the entity declared it.
 */
export class DropActivityMembers1797421921634 implements MigrationInterface {
    name = 'DropActivityMembers1797421921634'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE "ActivityMembers"`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "ActivityMembers" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "activity_id" uuid NOT NULL, "member_id" uuid NOT NULL, "user_id" uuid, CONSTRAINT "ActivityMembers_activity_member_user_idx" UNIQUE ("activity_id", "member_id", "user_id"), CONSTRAINT "PK_73e1eed1957f10d17483d48dd28" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_140135a0d5d0ea9d4969cd7cee" ON "ActivityMembers" ("created_at") `);
        await queryRunner.query(`CREATE INDEX "IDX_593dac5d34e87fda4dfd6266f1" ON "ActivityMembers" ("updated_at") `);
        await queryRunner.query(`CREATE INDEX "ActivityMembers_activity_id_idx" ON "ActivityMembers" ("activity_id") `);
        await queryRunner.query(`CREATE INDEX "ActivityMembers_member_id_idx" ON "ActivityMembers" ("member_id") `);
        await queryRunner.query(`CREATE INDEX "ActivityMembers_user_id_idx" ON "ActivityMembers" ("user_id") `);
        await queryRunner.query(`ALTER TABLE "ActivityMembers" ADD CONSTRAINT "FK_960ad79795412126f3e0f1c2322" FOREIGN KEY ("activity_id") REFERENCES "Activities"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "ActivityMembers" ADD CONSTRAINT "FK_c8c6e6e5293badf7f99bdc7974f" FOREIGN KEY ("member_id") REFERENCES "CourseMembers"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "ActivityMembers" ADD CONSTRAINT "FK_de88cbf804475810a93bc018640" FOREIGN KEY ("user_id") REFERENCES "Users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

}
