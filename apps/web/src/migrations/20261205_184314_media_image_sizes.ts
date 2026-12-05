import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "payload"."media" ADD COLUMN "sizes_card_url" varchar;
  ALTER TABLE "payload"."media" ADD COLUMN "sizes_card_width" numeric;
  ALTER TABLE "payload"."media" ADD COLUMN "sizes_card_height" numeric;
  ALTER TABLE "payload"."media" ADD COLUMN "sizes_card_mime_type" varchar;
  ALTER TABLE "payload"."media" ADD COLUMN "sizes_card_filesize" numeric;
  ALTER TABLE "payload"."media" ADD COLUMN "sizes_card_filename" varchar;
  ALTER TABLE "payload"."media" ADD COLUMN "sizes_large_url" varchar;
  ALTER TABLE "payload"."media" ADD COLUMN "sizes_large_width" numeric;
  ALTER TABLE "payload"."media" ADD COLUMN "sizes_large_height" numeric;
  ALTER TABLE "payload"."media" ADD COLUMN "sizes_large_mime_type" varchar;
  ALTER TABLE "payload"."media" ADD COLUMN "sizes_large_filesize" numeric;
  ALTER TABLE "payload"."media" ADD COLUMN "sizes_large_filename" varchar;
  CREATE INDEX "media_sizes_card_sizes_card_filename_idx" ON "payload"."media" USING btree ("sizes_card_filename");
  CREATE INDEX "media_sizes_large_sizes_large_filename_idx" ON "payload"."media" USING btree ("sizes_large_filename");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP INDEX "payload"."media_sizes_card_sizes_card_filename_idx";
  DROP INDEX "payload"."media_sizes_large_sizes_large_filename_idx";
  ALTER TABLE "payload"."media" DROP COLUMN "sizes_card_url";
  ALTER TABLE "payload"."media" DROP COLUMN "sizes_card_width";
  ALTER TABLE "payload"."media" DROP COLUMN "sizes_card_height";
  ALTER TABLE "payload"."media" DROP COLUMN "sizes_card_mime_type";
  ALTER TABLE "payload"."media" DROP COLUMN "sizes_card_filesize";
  ALTER TABLE "payload"."media" DROP COLUMN "sizes_card_filename";
  ALTER TABLE "payload"."media" DROP COLUMN "sizes_large_url";
  ALTER TABLE "payload"."media" DROP COLUMN "sizes_large_width";
  ALTER TABLE "payload"."media" DROP COLUMN "sizes_large_height";
  ALTER TABLE "payload"."media" DROP COLUMN "sizes_large_mime_type";
  ALTER TABLE "payload"."media" DROP COLUMN "sizes_large_filesize";
  ALTER TABLE "payload"."media" DROP COLUMN "sizes_large_filename";`)
}
