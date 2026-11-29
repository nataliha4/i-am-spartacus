CREATE TABLE "tracking_shares" (
	"owner_user_id" text NOT NULL,
	"viewer_user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tracking_shares_owner_user_id_viewer_user_id_pk" PRIMARY KEY("owner_user_id","viewer_user_id"),
	CONSTRAINT "tracking_shares_no_self_share" CHECK ("tracking_shares"."owner_user_id" <> "tracking_shares"."viewer_user_id")
);
--> statement-breakpoint
ALTER TABLE "tracking_shares" ADD CONSTRAINT "tracking_shares_owner_user_id_auth_user_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."auth_user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tracking_shares" ADD CONSTRAINT "tracking_shares_viewer_user_id_auth_user_id_fk" FOREIGN KEY ("viewer_user_id") REFERENCES "public"."auth_user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "tracking_shares_viewer_idx" ON "tracking_shares" USING btree ("viewer_user_id");