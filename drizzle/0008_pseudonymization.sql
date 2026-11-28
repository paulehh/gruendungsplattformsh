ALTER TABLE "ai_audit_log" ADD COLUMN "pseudonymized" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "ai_settings" ADD COLUMN "pseudonymize" boolean DEFAULT true NOT NULL;