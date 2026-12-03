ALTER TABLE "tracking_checklists" ADD COLUMN "created_by_user_id" text;--> statement-breakpoint
ALTER TABLE "tracking_entries" ADD COLUMN "created_by_user_id" text;--> statement-breakpoint
ALTER TABLE "tracking_fasts" ADD COLUMN "created_by_user_id" text;--> statement-breakpoint
ALTER TABLE "tracking_schedules" ADD COLUMN "created_by_user_id" text;--> statement-breakpoint
ALTER TABLE "tracking_settings" ADD COLUMN "created_by_user_id" text;--> statement-breakpoint
ALTER TABLE "tracking_shares" ADD COLUMN "role" text DEFAULT 'viewer' NOT NULL;--> statement-breakpoint
ALTER TABLE "tracking_checklists" ADD CONSTRAINT "tracking_checklists_created_by_user_id_auth_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."auth_user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tracking_entries" ADD CONSTRAINT "tracking_entries_created_by_user_id_auth_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."auth_user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tracking_fasts" ADD CONSTRAINT "tracking_fasts_created_by_user_id_auth_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."auth_user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tracking_schedules" ADD CONSTRAINT "tracking_schedules_created_by_user_id_auth_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."auth_user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tracking_settings" ADD CONSTRAINT "tracking_settings_created_by_user_id_auth_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."auth_user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tracking_shares" ADD CONSTRAINT "tracking_shares_role_valid" CHECK ("tracking_shares"."role" IN ('viewer','editor'));