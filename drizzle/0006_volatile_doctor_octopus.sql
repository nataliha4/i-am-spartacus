CREATE TABLE "tracking_entry_photos" (
	"id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"entry_id" uuid NOT NULL,
	"media_type" text NOT NULL,
	"data" "bytea" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tracking_entry_photos_user_id_id_pk" PRIMARY KEY("user_id","id"),
	CONSTRAINT "entry_photos_media_type_valid" CHECK ("tracking_entry_photos"."media_type" IN ('image/jpeg','image/png','image/webp'))
);
--> statement-breakpoint
ALTER TABLE "tracking_entry_photos" ADD CONSTRAINT "tracking_entry_photos_user_id_auth_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."auth_user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tracking_entry_photos" ADD CONSTRAINT "tracking_entry_photos_user_id_entry_id_tracking_entries_user_id_id_fk" FOREIGN KEY ("user_id","entry_id") REFERENCES "public"."tracking_entries"("user_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "entry_photos_entry_idx" ON "tracking_entry_photos" USING btree ("user_id","entry_id");