CREATE TABLE "tracking_schedule_photos" (
	"id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"schedule_id" uuid NOT NULL,
	"media_type" text NOT NULL,
	"data" "bytea" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tracking_schedule_photos_user_id_id_pk" PRIMARY KEY("user_id","id"),
	CONSTRAINT "schedule_photos_media_type_valid" CHECK ("tracking_schedule_photos"."media_type" IN ('image/jpeg','image/png','image/webp'))
);
--> statement-breakpoint
ALTER TABLE "tracking_schedule_photos" ADD CONSTRAINT "tracking_schedule_photos_user_id_auth_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."auth_user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tracking_schedule_photos" ADD CONSTRAINT "schedule_photos_schedule_fk" FOREIGN KEY ("user_id","schedule_id") REFERENCES "public"."tracking_schedules"("user_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "schedule_photos_schedule_idx" ON "tracking_schedule_photos" USING btree ("user_id","schedule_id");