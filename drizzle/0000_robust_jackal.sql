CREATE TABLE "dialect" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "lesson" (
	"id" text PRIMARY KEY NOT NULL,
	"scenario_id" text NOT NULL,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"minutes" integer DEFAULT 5 NOT NULL,
	"position" integer NOT NULL,
	"media" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"source_url" text NOT NULL,
	"review_status" text DEFAULT 'demo' NOT NULL,
	"published" boolean DEFAULT true NOT NULL,
	CONSTRAINT "lesson_positive_minutes" CHECK ("lesson"."minutes" between 1 and 60)
);
--> statement-breakpoint
CREATE TABLE "lesson_progress" (
	"user_id" uuid NOT NULL,
	"lesson_id" text NOT NULL,
	"completed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lesson_progress_user_id_lesson_id_pk" PRIMARY KEY("user_id","lesson_id")
);
--> statement-breakpoint
CREATE TABLE "lesson_vocab" (
	"lesson_id" text NOT NULL,
	"vocab_id" text NOT NULL,
	"position" integer NOT NULL,
	CONSTRAINT "lesson_vocab_lesson_id_vocab_id_pk" PRIMARY KEY("lesson_id","vocab_id")
);
--> statement-breakpoint
CREATE TABLE "practice_item" (
	"id" text PRIMARY KEY NOT NULL,
	"lesson_id" text NOT NULL,
	"vocab_id" text NOT NULL,
	"kind" text NOT NULL,
	"prompt" text NOT NULL,
	"options" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"answer" text,
	"explanation" text NOT NULL,
	"position" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "practice_reference" (
	"practice_item_id" text NOT NULL,
	"vocab_dialect_id" uuid NOT NULL,
	CONSTRAINT "practice_reference_practice_item_id_vocab_dialect_id_pk" PRIMARY KEY("practice_item_id","vocab_dialect_id")
);
--> statement-breakpoint
CREATE TABLE "quiz_attempt" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"practice_item_id" text NOT NULL,
	"dialect_id" text NOT NULL,
	"answer" text NOT NULL,
	"correct" boolean NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "scenario" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"position" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "session" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "speech_attempt" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"practice_item_id" text NOT NULL,
	"dialect_id" text NOT NULL,
	"duration_ms" integer NOT NULL,
	"status" text NOT NULL,
	"transcript" text,
	"model" text,
	"confidence" real,
	"score" real,
	"feedback" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "speech_score_range" CHECK ("speech_attempt"."score" between 0 and 100),
	CONSTRAINT "speech_confidence_range" CHECK ("speech_attempt"."confidence" between 0 and 1),
	CONSTRAINT "speech_score_evaluated" CHECK (("speech_attempt"."status" = 'evaluated') = ("speech_attempt"."score" is not null))
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"name" text NOT NULL,
	"password_hash" text NOT NULL,
	"role" text DEFAULT 'learner' NOT NULL,
	"dialect_id" text DEFAULT 'sixian' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "vocab" (
	"id" text PRIMARY KEY NOT NULL,
	"scenario_id" text NOT NULL,
	"meaning" text NOT NULL,
	"source_url" text NOT NULL,
	"review_status" text DEFAULT 'demo' NOT NULL,
	"position" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "vocab_dialect" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"vocab_id" text NOT NULL,
	"dialect_id" text NOT NULL,
	"term" text NOT NULL,
	"pinyin" text NOT NULL,
	"example_hakka" text,
	"example_mandarin" text,
	"example_audio_url" text,
	"audio_url" text,
	"source_url" text NOT NULL,
	"license" text NOT NULL,
	"review_status" text DEFAULT 'demo' NOT NULL,
	CONSTRAINT "vocab_dialect_pair" UNIQUE("vocab_id","dialect_id")
);
--> statement-breakpoint
CREATE TABLE "vocab_progress" (
	"user_id" uuid NOT NULL,
	"vocab_id" text NOT NULL,
	"dialect_id" text NOT NULL,
	"favorite" boolean DEFAULT true NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "vocab_progress_user_id_vocab_id_dialect_id_pk" PRIMARY KEY("user_id","vocab_id","dialect_id")
);
--> statement-breakpoint
ALTER TABLE "lesson" ADD CONSTRAINT "lesson_scenario_id_scenario_id_fk" FOREIGN KEY ("scenario_id") REFERENCES "public"."scenario"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesson_progress" ADD CONSTRAINT "lesson_progress_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesson_progress" ADD CONSTRAINT "lesson_progress_lesson_id_lesson_id_fk" FOREIGN KEY ("lesson_id") REFERENCES "public"."lesson"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesson_vocab" ADD CONSTRAINT "lesson_vocab_lesson_id_lesson_id_fk" FOREIGN KEY ("lesson_id") REFERENCES "public"."lesson"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesson_vocab" ADD CONSTRAINT "lesson_vocab_vocab_id_vocab_id_fk" FOREIGN KEY ("vocab_id") REFERENCES "public"."vocab"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "practice_item" ADD CONSTRAINT "practice_item_lesson_id_lesson_id_fk" FOREIGN KEY ("lesson_id") REFERENCES "public"."lesson"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "practice_item" ADD CONSTRAINT "practice_item_vocab_id_vocab_id_fk" FOREIGN KEY ("vocab_id") REFERENCES "public"."vocab"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "practice_reference" ADD CONSTRAINT "practice_reference_practice_item_id_practice_item_id_fk" FOREIGN KEY ("practice_item_id") REFERENCES "public"."practice_item"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "practice_reference" ADD CONSTRAINT "practice_reference_vocab_dialect_id_vocab_dialect_id_fk" FOREIGN KEY ("vocab_dialect_id") REFERENCES "public"."vocab_dialect"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quiz_attempt" ADD CONSTRAINT "quiz_attempt_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quiz_attempt" ADD CONSTRAINT "quiz_attempt_practice_item_id_practice_item_id_fk" FOREIGN KEY ("practice_item_id") REFERENCES "public"."practice_item"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quiz_attempt" ADD CONSTRAINT "quiz_attempt_dialect_id_dialect_id_fk" FOREIGN KEY ("dialect_id") REFERENCES "public"."dialect"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "speech_attempt" ADD CONSTRAINT "speech_attempt_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "speech_attempt" ADD CONSTRAINT "speech_attempt_practice_item_id_practice_item_id_fk" FOREIGN KEY ("practice_item_id") REFERENCES "public"."practice_item"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "speech_attempt" ADD CONSTRAINT "speech_attempt_dialect_id_dialect_id_fk" FOREIGN KEY ("dialect_id") REFERENCES "public"."dialect"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_dialect_id_dialect_id_fk" FOREIGN KEY ("dialect_id") REFERENCES "public"."dialect"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vocab" ADD CONSTRAINT "vocab_scenario_id_scenario_id_fk" FOREIGN KEY ("scenario_id") REFERENCES "public"."scenario"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vocab_dialect" ADD CONSTRAINT "vocab_dialect_vocab_id_vocab_id_fk" FOREIGN KEY ("vocab_id") REFERENCES "public"."vocab"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vocab_dialect" ADD CONSTRAINT "vocab_dialect_dialect_id_dialect_id_fk" FOREIGN KEY ("dialect_id") REFERENCES "public"."dialect"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vocab_progress" ADD CONSTRAINT "vocab_progress_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vocab_progress" ADD CONSTRAINT "vocab_progress_vocab_id_dialect_id_vocab_dialect_vocab_id_dialect_id_fk" FOREIGN KEY ("vocab_id","dialect_id") REFERENCES "public"."vocab_dialect"("vocab_id","dialect_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "lesson_scenario_idx" ON "lesson" USING btree ("scenario_id");--> statement-breakpoint
CREATE INDEX "lesson_progress_lesson_idx" ON "lesson_progress" USING btree ("lesson_id");--> statement-breakpoint
CREATE INDEX "lesson_vocab_word_idx" ON "lesson_vocab" USING btree ("vocab_id");--> statement-breakpoint
CREATE INDEX "practice_item_lesson_idx" ON "practice_item" USING btree ("lesson_id");--> statement-breakpoint
CREATE INDEX "practice_item_vocab_idx" ON "practice_item" USING btree ("vocab_id");--> statement-breakpoint
CREATE INDEX "practice_reference_word_idx" ON "practice_reference" USING btree ("vocab_dialect_id");--> statement-breakpoint
CREATE INDEX "quiz_user_date_idx" ON "quiz_attempt" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "quiz_item_idx" ON "quiz_attempt" USING btree ("practice_item_id");--> statement-breakpoint
CREATE INDEX "quiz_dialect_idx" ON "quiz_attempt" USING btree ("dialect_id");--> statement-breakpoint
CREATE INDEX "session_user_idx" ON "session" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "session_expiry_idx" ON "session" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "speech_user_date_idx" ON "speech_attempt" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "speech_item_idx" ON "speech_attempt" USING btree ("practice_item_id");--> statement-breakpoint
CREATE INDEX "speech_dialect_idx" ON "speech_attempt" USING btree ("dialect_id");--> statement-breakpoint
CREATE INDEX "users_dialect_idx" ON "users" USING btree ("dialect_id");--> statement-breakpoint
CREATE INDEX "vocab_scenario_idx" ON "vocab" USING btree ("scenario_id");--> statement-breakpoint
CREATE INDEX "vocab_dialect_accent_idx" ON "vocab_dialect" USING btree ("dialect_id");--> statement-breakpoint
CREATE INDEX "vocab_progress_word_idx" ON "vocab_progress" USING btree ("vocab_id","dialect_id");