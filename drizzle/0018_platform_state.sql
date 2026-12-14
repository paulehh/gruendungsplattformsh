CREATE TABLE "platform_state" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"maintenance" boolean DEFAULT false NOT NULL,
	"maintenance_since" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "platform_state" ADD CONSTRAINT "platform_state_single_row" CHECK ("id" = 1);--> statement-breakpoint
INSERT INTO "platform_state" ("id") VALUES (1) ON CONFLICT DO NOTHING;
