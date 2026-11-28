CREATE TYPE "public"."ai_audit_status" AS ENUM('ok', 'error', 'refused');--> statement-breakpoint
CREATE TYPE "public"."ai_message_role" AS ENUM('user', 'assistant');--> statement-breakpoint
CREATE TYPE "public"."membership_status" AS ENUM('active', 'deactivated');--> statement-breakpoint
CREATE TYPE "public"."member_role" AS ENUM('admin', 'advisor', 'founder');--> statement-breakpoint
CREATE TYPE "public"."task_audience" AS ENUM('team', 'advisors');--> statement-breakpoint
CREATE TYPE "public"."task_kind" AS ENUM('task', 'milestone', 'consultation');--> statement-breakpoint
CREATE TYPE "public"."task_status" AS ENUM('open', 'in_progress', 'done', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."team_status" AS ENUM('active', 'paused', 'archived');--> statement-breakpoint
CREATE TYPE "public"."crm_appointment_kind" AS ENUM('consultation', 'deadline', 'event');--> statement-breakpoint
CREATE TYPE "public"."crm_consultation_source" AS ENUM('assistant', 'manual');--> statement-breakpoint
CREATE TYPE "public"."crm_consultation_status" AS ENUM('open', 'scheduled', 'done', 'dismissed');--> statement-breakpoint
CREATE TYPE "public"."knowledge_article_status" AS ENUM('draft', 'published');--> statement-breakpoint
CREATE TYPE "public"."knowledge_article_type" AS ENUM('article', 'template', 'checklist', 'link');--> statement-breakpoint
CREATE TYPE "public"."knowledge_audience" AS ENUM('all', 'advisors');--> statement-breakpoint
CREATE TYPE "public"."knowledge_source" AS ENUM('manual', 'import');--> statement-breakpoint
CREATE TYPE "public"."readiness_assessment_kind" AS ENUM('self', 'external');--> statement-breakpoint
CREATE TYPE "public"."readiness_assessment_status" AS ENUM('draft', 'submitted');--> statement-breakpoint
CREATE TYPE "public"."readiness_round_status" AS ENUM('open', 'closed');--> statement-breakpoint
CREATE TYPE "public"."readiness_suggestion_source" AS ENUM('rule', 'ai', 'manual');--> statement-breakpoint
CREATE TYPE "public"."readiness_suggestion_status" AS ENUM('proposed', 'approved', 'rejected', 'converted');--> statement-breakpoint
CREATE TABLE "ai_audit_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"user_id" uuid,
	"purpose" text NOT NULL,
	"provider_id" text NOT NULL,
	"model" text NOT NULL,
	"external" boolean NOT NULL,
	"data_classes" text[] NOT NULL,
	"blocked_data_classes" text[] NOT NULL,
	"record_refs" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"prompt_id" text NOT NULL,
	"prompt_version" integer NOT NULL,
	"input_tokens" integer,
	"output_tokens" integer,
	"duration_ms" integer NOT NULL,
	"status" "ai_audit_status" NOT NULL,
	"escalated" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ai_audit_log" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "ai_conversation" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"team_id" uuid,
	"title" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ai_conversation" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "ai_data_policy" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"provider_id" text NOT NULL,
	"data_class" text NOT NULL,
	"allowed" boolean NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ai_data_policy" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "ai_message" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"conversation_id" uuid NOT NULL,
	"role" "ai_message_role" NOT NULL,
	"content" text NOT NULL,
	"sources" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"meta" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ai_message" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "ai_settings" (
	"organization_id" uuid PRIMARY KEY NOT NULL,
	"provider_id" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ai_settings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "ai_team_consent" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"team_id" uuid NOT NULL,
	"area" text NOT NULL,
	"allowed" boolean NOT NULL,
	"updated_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ai_team_consent" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "account" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp with time zone,
	"refresh_token_expires_at" timestamp with time zone,
	"scope" text,
	"password" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audit_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"actor_id" uuid,
	"action" text NOT NULL,
	"entity_type" text,
	"entity_id" text,
	"meta" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "audit_log" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "invitation" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"email" text NOT NULL,
	"role" "member_role" NOT NULL,
	"team_id" uuid,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"accepted_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	"invited_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "invitation_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
ALTER TABLE "invitation" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "membership" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"role" "member_role" NOT NULL,
	"status" "membership_status" DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "membership" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "organization" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "organization_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
ALTER TABLE "organization" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "organization_branding" (
	"organization_id" uuid PRIMARY KEY NOT NULL,
	"primary_color" text,
	"logo_key" text,
	"logo_mime" text,
	"imprint" text DEFAULT '' NOT NULL,
	"privacy_policy" text DEFAULT '' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "organization_branding" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "organization_module" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"module_id" text NOT NULL,
	"enabled" boolean NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "organization_module" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "session" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"token" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "session_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "task" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"team_id" uuid,
	"title" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"kind" "task_kind" DEFAULT 'task' NOT NULL,
	"audience" "task_audience" DEFAULT 'team' NOT NULL,
	"status" "task_status" DEFAULT 'open' NOT NULL,
	"due_date" date,
	"assignee_id" uuid,
	"source_type" text,
	"source_id" uuid,
	"created_by" uuid,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "task" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "team" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"name" text NOT NULL,
	"tagline" text DEFAULT '' NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"university_id" uuid,
	"phase_id" uuid,
	"phase_position" integer DEFAULT 0 NOT NULL,
	"status" "team_status" DEFAULT 'active' NOT NULL,
	"lead_advisor_id" uuid,
	"founded_on" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "team" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "team_member" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"team_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"position" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "team_member" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "team_phase" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"position" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "team_phase" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "university" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"name" text NOT NULL,
	"city" text,
	"is_home" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "university" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "user" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "verification" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "crm_appointment" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"team_id" uuid,
	"title" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"kind" "crm_appointment_kind" DEFAULT 'consultation' NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone,
	"location" text DEFAULT '' NOT NULL,
	"visible_to_team" boolean DEFAULT true NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "crm_appointment" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "crm_consultation_request" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"team_id" uuid NOT NULL,
	"requested_by" uuid,
	"source" "crm_consultation_source" NOT NULL,
	"reason" text NOT NULL,
	"summary" text NOT NULL,
	"status" "crm_consultation_status" DEFAULT 'open' NOT NULL,
	"task_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "crm_consultation_request" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "crm_note" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"team_id" uuid NOT NULL,
	"author_id" uuid,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "crm_note" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "knowledge_article" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"category_id" uuid,
	"title" text NOT NULL,
	"slug" text NOT NULL,
	"summary" text DEFAULT '' NOT NULL,
	"body" text DEFAULT '' NOT NULL,
	"type" "knowledge_article_type" DEFAULT 'article' NOT NULL,
	"url" text,
	"tags" text[] DEFAULT '{}'::text[] NOT NULL,
	"status" "knowledge_article_status" DEFAULT 'draft' NOT NULL,
	"audience" "knowledge_audience" DEFAULT 'all' NOT NULL,
	"source" "knowledge_source" DEFAULT 'manual' NOT NULL,
	"external_id" text,
	"search" "tsvector" GENERATED ALWAYS AS (setweight(to_tsvector('german', coalesce("knowledge_article"."title", '')), 'A') || setweight(to_tsvector('german', coalesce("knowledge_article"."summary", '')), 'B') || setweight(to_tsvector('german', coalesce("knowledge_article"."body", '')), 'C')) STORED,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "knowledge_article" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "knowledge_article_link" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"article_id" uuid NOT NULL,
	"dimension_key" text NOT NULL,
	"level_min" integer NOT NULL,
	"level_max" integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE "knowledge_article_link" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "knowledge_category" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "knowledge_category" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "knowledge_chunk" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"article_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"heading" text DEFAULT '' NOT NULL,
	"content" text NOT NULL,
	"search" "tsvector" GENERATED ALWAYS AS (setweight(to_tsvector('german', coalesce("knowledge_chunk"."heading", '')), 'A') || setweight(to_tsvector('german', coalesce("knowledge_chunk"."content", '')), 'B')) STORED,
	"embedding" vector,
	"embedding_model" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "knowledge_chunk" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "readiness_assessment" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"round_id" uuid NOT NULL,
	"team_id" uuid NOT NULL,
	"kind" "readiness_assessment_kind" NOT NULL,
	"status" "readiness_assessment_status" DEFAULT 'draft' NOT NULL,
	"assessor_id" uuid,
	"submitted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "readiness_assessment" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "readiness_dimension" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"model_id" uuid NOT NULL,
	"key" text NOT NULL,
	"name" text NOT NULL,
	"short_name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"position" integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE "readiness_dimension" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "readiness_level" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"dimension_id" uuid NOT NULL,
	"level" integer NOT NULL,
	"title" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"criteria" jsonb DEFAULT '[]'::jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "readiness_level" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "readiness_model" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "readiness_model" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "readiness_rating" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"assessment_id" uuid NOT NULL,
	"dimension_id" uuid NOT NULL,
	"level" integer,
	"rationale" text DEFAULT '' NOT NULL,
	"evidence" text DEFAULT '' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "readiness_rating" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "readiness_round" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"team_id" uuid NOT NULL,
	"model_id" uuid NOT NULL,
	"title" text NOT NULL,
	"status" "readiness_round_status" DEFAULT 'open' NOT NULL,
	"started_by" uuid,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"closed_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "readiness_round" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "readiness_suggestion" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"team_id" uuid NOT NULL,
	"round_id" uuid NOT NULL,
	"dimension_id" uuid NOT NULL,
	"target_level" integer NOT NULL,
	"source" "readiness_suggestion_source" NOT NULL,
	"title" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"sources" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"status" "readiness_suggestion_status" DEFAULT 'proposed' NOT NULL,
	"task_id" uuid,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "readiness_suggestion" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "ai_audit_log" ADD CONSTRAINT "ai_audit_log_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_audit_log" ADD CONSTRAINT "ai_audit_log_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_conversation" ADD CONSTRAINT "ai_conversation_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_conversation" ADD CONSTRAINT "ai_conversation_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_conversation" ADD CONSTRAINT "ai_conversation_team_id_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_data_policy" ADD CONSTRAINT "ai_data_policy_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_message" ADD CONSTRAINT "ai_message_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_message" ADD CONSTRAINT "ai_message_conversation_id_ai_conversation_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."ai_conversation"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_settings" ADD CONSTRAINT "ai_settings_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_team_consent" ADD CONSTRAINT "ai_team_consent_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_team_consent" ADD CONSTRAINT "ai_team_consent_team_id_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_team_consent" ADD CONSTRAINT "ai_team_consent_updated_by_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_actor_id_user_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invitation" ADD CONSTRAINT "invitation_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invitation" ADD CONSTRAINT "invitation_team_id_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invitation" ADD CONSTRAINT "invitation_invited_by_user_id_fk" FOREIGN KEY ("invited_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "membership" ADD CONSTRAINT "membership_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "membership" ADD CONSTRAINT "membership_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_branding" ADD CONSTRAINT "organization_branding_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_module" ADD CONSTRAINT "organization_module_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task" ADD CONSTRAINT "task_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task" ADD CONSTRAINT "task_team_id_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task" ADD CONSTRAINT "task_assignee_id_user_id_fk" FOREIGN KEY ("assignee_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task" ADD CONSTRAINT "task_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team" ADD CONSTRAINT "team_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team" ADD CONSTRAINT "team_university_id_university_id_fk" FOREIGN KEY ("university_id") REFERENCES "public"."university"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team" ADD CONSTRAINT "team_phase_id_team_phase_id_fk" FOREIGN KEY ("phase_id") REFERENCES "public"."team_phase"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team" ADD CONSTRAINT "team_lead_advisor_id_user_id_fk" FOREIGN KEY ("lead_advisor_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_member" ADD CONSTRAINT "team_member_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_member" ADD CONSTRAINT "team_member_team_id_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_member" ADD CONSTRAINT "team_member_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_phase" ADD CONSTRAINT "team_phase_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "university" ADD CONSTRAINT "university_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_appointment" ADD CONSTRAINT "crm_appointment_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_appointment" ADD CONSTRAINT "crm_appointment_team_id_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_appointment" ADD CONSTRAINT "crm_appointment_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_consultation_request" ADD CONSTRAINT "crm_consultation_request_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_consultation_request" ADD CONSTRAINT "crm_consultation_request_team_id_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_consultation_request" ADD CONSTRAINT "crm_consultation_request_requested_by_user_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_consultation_request" ADD CONSTRAINT "crm_consultation_request_task_id_task_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."task"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_note" ADD CONSTRAINT "crm_note_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_note" ADD CONSTRAINT "crm_note_team_id_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_note" ADD CONSTRAINT "crm_note_author_id_user_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge_article" ADD CONSTRAINT "knowledge_article_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge_article" ADD CONSTRAINT "knowledge_article_category_id_knowledge_category_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."knowledge_category"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge_article" ADD CONSTRAINT "knowledge_article_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge_article" ADD CONSTRAINT "knowledge_article_updated_by_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge_article_link" ADD CONSTRAINT "knowledge_article_link_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge_article_link" ADD CONSTRAINT "knowledge_article_link_article_id_knowledge_article_id_fk" FOREIGN KEY ("article_id") REFERENCES "public"."knowledge_article"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge_category" ADD CONSTRAINT "knowledge_category_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge_chunk" ADD CONSTRAINT "knowledge_chunk_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge_chunk" ADD CONSTRAINT "knowledge_chunk_article_id_knowledge_article_id_fk" FOREIGN KEY ("article_id") REFERENCES "public"."knowledge_article"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "readiness_assessment" ADD CONSTRAINT "readiness_assessment_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "readiness_assessment" ADD CONSTRAINT "readiness_assessment_round_id_readiness_round_id_fk" FOREIGN KEY ("round_id") REFERENCES "public"."readiness_round"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "readiness_assessment" ADD CONSTRAINT "readiness_assessment_team_id_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "readiness_assessment" ADD CONSTRAINT "readiness_assessment_assessor_id_user_id_fk" FOREIGN KEY ("assessor_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "readiness_dimension" ADD CONSTRAINT "readiness_dimension_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "readiness_dimension" ADD CONSTRAINT "readiness_dimension_model_id_readiness_model_id_fk" FOREIGN KEY ("model_id") REFERENCES "public"."readiness_model"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "readiness_level" ADD CONSTRAINT "readiness_level_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "readiness_level" ADD CONSTRAINT "readiness_level_dimension_id_readiness_dimension_id_fk" FOREIGN KEY ("dimension_id") REFERENCES "public"."readiness_dimension"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "readiness_model" ADD CONSTRAINT "readiness_model_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "readiness_rating" ADD CONSTRAINT "readiness_rating_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "readiness_rating" ADD CONSTRAINT "readiness_rating_assessment_id_readiness_assessment_id_fk" FOREIGN KEY ("assessment_id") REFERENCES "public"."readiness_assessment"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "readiness_rating" ADD CONSTRAINT "readiness_rating_dimension_id_readiness_dimension_id_fk" FOREIGN KEY ("dimension_id") REFERENCES "public"."readiness_dimension"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "readiness_round" ADD CONSTRAINT "readiness_round_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "readiness_round" ADD CONSTRAINT "readiness_round_team_id_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "readiness_round" ADD CONSTRAINT "readiness_round_model_id_readiness_model_id_fk" FOREIGN KEY ("model_id") REFERENCES "public"."readiness_model"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "readiness_round" ADD CONSTRAINT "readiness_round_started_by_user_id_fk" FOREIGN KEY ("started_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "readiness_suggestion" ADD CONSTRAINT "readiness_suggestion_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "readiness_suggestion" ADD CONSTRAINT "readiness_suggestion_team_id_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "readiness_suggestion" ADD CONSTRAINT "readiness_suggestion_round_id_readiness_round_id_fk" FOREIGN KEY ("round_id") REFERENCES "public"."readiness_round"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "readiness_suggestion" ADD CONSTRAINT "readiness_suggestion_dimension_id_readiness_dimension_id_fk" FOREIGN KEY ("dimension_id") REFERENCES "public"."readiness_dimension"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "readiness_suggestion" ADD CONSTRAINT "readiness_suggestion_task_id_task_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."task"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "readiness_suggestion" ADD CONSTRAINT "readiness_suggestion_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "readiness_suggestion" ADD CONSTRAINT "readiness_suggestion_updated_by_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ai_audit_log_org_created_idx" ON "ai_audit_log" USING btree ("organization_id","created_at");--> statement-breakpoint
CREATE INDEX "ai_conversation_user_idx" ON "ai_conversation" USING btree ("user_id","updated_at");--> statement-breakpoint
CREATE UNIQUE INDEX "ai_data_policy_unique" ON "ai_data_policy" USING btree ("organization_id","provider_id","data_class");--> statement-breakpoint
CREATE INDEX "ai_message_conversation_idx" ON "ai_message" USING btree ("conversation_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "ai_team_consent_unique" ON "ai_team_consent" USING btree ("team_id","area");--> statement-breakpoint
CREATE INDEX "account_user_idx" ON "account" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "audit_log_org_created_idx" ON "audit_log" USING btree ("organization_id","created_at");--> statement-breakpoint
CREATE INDEX "invitation_org_idx" ON "invitation" USING btree ("organization_id");--> statement-breakpoint
CREATE UNIQUE INDEX "membership_org_user_unique" ON "membership" USING btree ("organization_id","user_id");--> statement-breakpoint
CREATE INDEX "membership_user_idx" ON "membership" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "organization_module_unique" ON "organization_module" USING btree ("organization_id","module_id");--> statement-breakpoint
CREATE INDEX "session_user_idx" ON "session" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "task_org_team_idx" ON "task" USING btree ("organization_id","team_id");--> statement-breakpoint
CREATE INDEX "task_due_idx" ON "task" USING btree ("organization_id","due_date");--> statement-breakpoint
CREATE INDEX "team_org_idx" ON "team" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "team_phase_idx" ON "team" USING btree ("phase_id","phase_position");--> statement-breakpoint
CREATE UNIQUE INDEX "team_member_unique" ON "team_member" USING btree ("team_id","user_id");--> statement-breakpoint
CREATE INDEX "team_member_user_idx" ON "team_member" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "team_phase_org_idx" ON "team_phase" USING btree ("organization_id","position");--> statement-breakpoint
CREATE INDEX "university_org_idx" ON "university" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "verification_identifier_idx" ON "verification" USING btree ("identifier");--> statement-breakpoint
CREATE INDEX "crm_appointment_org_start_idx" ON "crm_appointment" USING btree ("organization_id","starts_at");--> statement-breakpoint
CREATE INDEX "crm_appointment_team_idx" ON "crm_appointment" USING btree ("team_id");--> statement-breakpoint
CREATE INDEX "crm_consultation_org_status_idx" ON "crm_consultation_request" USING btree ("organization_id","status","created_at");--> statement-breakpoint
CREATE INDEX "crm_consultation_team_idx" ON "crm_consultation_request" USING btree ("team_id");--> statement-breakpoint
CREATE INDEX "crm_note_team_idx" ON "crm_note" USING btree ("team_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "knowledge_article_org_slug_unique" ON "knowledge_article" USING btree ("organization_id","slug");--> statement-breakpoint
CREATE UNIQUE INDEX "knowledge_article_org_external_unique" ON "knowledge_article" USING btree ("organization_id","external_id");--> statement-breakpoint
CREATE INDEX "knowledge_article_org_category_idx" ON "knowledge_article" USING btree ("organization_id","category_id");--> statement-breakpoint
CREATE INDEX "knowledge_article_search_idx" ON "knowledge_article" USING gin ("search");--> statement-breakpoint
CREATE INDEX "knowledge_article_link_article_idx" ON "knowledge_article_link" USING btree ("article_id");--> statement-breakpoint
CREATE INDEX "knowledge_article_link_dimension_idx" ON "knowledge_article_link" USING btree ("organization_id","dimension_key");--> statement-breakpoint
CREATE UNIQUE INDEX "knowledge_category_org_slug_unique" ON "knowledge_category" USING btree ("organization_id","slug");--> statement-breakpoint
CREATE INDEX "knowledge_category_org_position_idx" ON "knowledge_category" USING btree ("organization_id","position");--> statement-breakpoint
CREATE INDEX "knowledge_chunk_article_idx" ON "knowledge_chunk" USING btree ("article_id","position");--> statement-breakpoint
CREATE INDEX "knowledge_chunk_search_idx" ON "knowledge_chunk" USING gin ("search");--> statement-breakpoint
CREATE UNIQUE INDEX "readiness_assessment_round_kind_unique" ON "readiness_assessment" USING btree ("round_id","kind");--> statement-breakpoint
CREATE UNIQUE INDEX "readiness_dimension_key_unique" ON "readiness_dimension" USING btree ("model_id","key");--> statement-breakpoint
CREATE UNIQUE INDEX "readiness_level_unique" ON "readiness_level" USING btree ("dimension_id","level");--> statement-breakpoint
CREATE UNIQUE INDEX "readiness_model_active_unique" ON "readiness_model" USING btree ("organization_id") WHERE "readiness_model"."is_active";--> statement-breakpoint
CREATE UNIQUE INDEX "readiness_rating_unique" ON "readiness_rating" USING btree ("assessment_id","dimension_id");--> statement-breakpoint
CREATE INDEX "readiness_round_team_idx" ON "readiness_round" USING btree ("team_id","started_at");--> statement-breakpoint
CREATE UNIQUE INDEX "readiness_round_open_unique" ON "readiness_round" USING btree ("team_id") WHERE "readiness_round"."status" = 'open';--> statement-breakpoint
CREATE INDEX "readiness_suggestion_team_idx" ON "readiness_suggestion" USING btree ("team_id","round_id");--> statement-breakpoint
CREATE POLICY "ai_audit_log_tenant_isolation" ON "ai_audit_log" AS PERMISSIVE FOR ALL TO public USING ("ai_audit_log"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("ai_audit_log"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "ai_conversation_tenant_isolation" ON "ai_conversation" AS PERMISSIVE FOR ALL TO public USING ("ai_conversation"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("ai_conversation"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "ai_data_policy_tenant_isolation" ON "ai_data_policy" AS PERMISSIVE FOR ALL TO public USING ("ai_data_policy"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("ai_data_policy"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "ai_message_tenant_isolation" ON "ai_message" AS PERMISSIVE FOR ALL TO public USING ("ai_message"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("ai_message"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "ai_settings_tenant_isolation" ON "ai_settings" AS PERMISSIVE FOR ALL TO public USING ("ai_settings"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("ai_settings"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "ai_team_consent_tenant_isolation" ON "ai_team_consent" AS PERMISSIVE FOR ALL TO public USING ("ai_team_consent"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("ai_team_consent"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "audit_log_tenant_isolation" ON "audit_log" AS PERMISSIVE FOR ALL TO public USING ("audit_log"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("audit_log"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "invitation_tenant_isolation" ON "invitation" AS PERMISSIVE FOR ALL TO public USING ("invitation"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("invitation"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "invitation_token_lookup" ON "invitation" AS PERMISSIVE FOR SELECT TO public USING ("invitation"."token_hash" = nullif(current_setting('app.invitation_token_hash', true), ''));--> statement-breakpoint
CREATE POLICY "membership_tenant_isolation" ON "membership" AS PERMISSIVE FOR ALL TO public USING ("membership"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid or "membership"."user_id" = nullif(current_setting('app.user_id', true), '')::uuid) WITH CHECK ("membership"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "organization_tenant_isolation" ON "organization" AS PERMISSIVE FOR ALL TO public USING ("organization"."id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("organization"."id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "organization_branding_tenant_isolation" ON "organization_branding" AS PERMISSIVE FOR ALL TO public USING ("organization_branding"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("organization_branding"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "organization_module_tenant_isolation" ON "organization_module" AS PERMISSIVE FOR ALL TO public USING ("organization_module"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("organization_module"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "task_tenant_isolation" ON "task" AS PERMISSIVE FOR ALL TO public USING ("task"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("task"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "team_tenant_isolation" ON "team" AS PERMISSIVE FOR ALL TO public USING ("team"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("team"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "team_member_tenant_isolation" ON "team_member" AS PERMISSIVE FOR ALL TO public USING ("team_member"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("team_member"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "team_phase_tenant_isolation" ON "team_phase" AS PERMISSIVE FOR ALL TO public USING ("team_phase"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("team_phase"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "university_tenant_isolation" ON "university" AS PERMISSIVE FOR ALL TO public USING ("university"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("university"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "crm_appointment_tenant_isolation" ON "crm_appointment" AS PERMISSIVE FOR ALL TO public USING ("crm_appointment"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("crm_appointment"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "crm_consultation_request_tenant_isolation" ON "crm_consultation_request" AS PERMISSIVE FOR ALL TO public USING ("crm_consultation_request"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("crm_consultation_request"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "crm_note_tenant_isolation" ON "crm_note" AS PERMISSIVE FOR ALL TO public USING ("crm_note"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("crm_note"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "knowledge_article_tenant_isolation" ON "knowledge_article" AS PERMISSIVE FOR ALL TO public USING ("knowledge_article"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("knowledge_article"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "knowledge_article_link_tenant_isolation" ON "knowledge_article_link" AS PERMISSIVE FOR ALL TO public USING ("knowledge_article_link"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("knowledge_article_link"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "knowledge_category_tenant_isolation" ON "knowledge_category" AS PERMISSIVE FOR ALL TO public USING ("knowledge_category"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("knowledge_category"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "knowledge_chunk_tenant_isolation" ON "knowledge_chunk" AS PERMISSIVE FOR ALL TO public USING ("knowledge_chunk"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("knowledge_chunk"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "readiness_assessment_tenant_isolation" ON "readiness_assessment" AS PERMISSIVE FOR ALL TO public USING ("readiness_assessment"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("readiness_assessment"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "readiness_dimension_tenant_isolation" ON "readiness_dimension" AS PERMISSIVE FOR ALL TO public USING ("readiness_dimension"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("readiness_dimension"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "readiness_level_tenant_isolation" ON "readiness_level" AS PERMISSIVE FOR ALL TO public USING ("readiness_level"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("readiness_level"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "readiness_model_tenant_isolation" ON "readiness_model" AS PERMISSIVE FOR ALL TO public USING ("readiness_model"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("readiness_model"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "readiness_rating_tenant_isolation" ON "readiness_rating" AS PERMISSIVE FOR ALL TO public USING ("readiness_rating"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("readiness_rating"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "readiness_round_tenant_isolation" ON "readiness_round" AS PERMISSIVE FOR ALL TO public USING ("readiness_round"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("readiness_round"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "readiness_suggestion_tenant_isolation" ON "readiness_suggestion" AS PERMISSIVE FOR ALL TO public USING ("readiness_suggestion"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("readiness_suggestion"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid);