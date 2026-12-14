ALTER TABLE "invitation" ADD COLUMN "locale" text DEFAULT 'de' NOT NULL;--> statement-breakpoint
ALTER TABLE "organization" ADD COLUMN "default_locale" text DEFAULT 'de' NOT NULL;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "locale" text;--> statement-breakpoint
ALTER TABLE "invitation" ADD CONSTRAINT "invitation_locale_check" CHECK ("invitation"."locale" in ('de', 'en'));--> statement-breakpoint
ALTER TABLE "organization" ADD CONSTRAINT "organization_default_locale_check" CHECK ("organization"."default_locale" in ('de', 'en'));--> statement-breakpoint
ALTER TABLE "user" ADD CONSTRAINT "user_locale_check" CHECK ("user"."locale" in ('de', 'en'));