CREATE TABLE "lesson_activity" (
	"user_id" uuid NOT NULL,
	"lesson_id" text NOT NULL,
	"day" date NOT NULL,
	CONSTRAINT "lesson_activity_user_id_lesson_id_day_pk" PRIMARY KEY("user_id","lesson_id","day")
);
--> statement-breakpoint
ALTER TABLE "lesson_activity" ADD CONSTRAINT "lesson_activity_user_id_lesson_id_lesson_progress_user_id_lesson_id_fk" FOREIGN KEY ("user_id","lesson_id") REFERENCES "public"."lesson_progress"("user_id","lesson_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "lesson_activity_user_day_idx" ON "lesson_activity" USING btree ("user_id","day");
--> statement-breakpoint
INSERT INTO lesson_activity (user_id, lesson_id, day)
SELECT user_id, lesson_id, (completed_at AT TIME ZONE 'Asia/Taipei')::date FROM lesson_progress
ON CONFLICT DO NOTHING;
