CREATE TABLE "checkins" (
	"student_id" uuid NOT NULL,
	"day" date NOT NULL,
	"mood" smallint NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"talk" boolean DEFAULT false NOT NULL,
	"seen_by" uuid,
	"seen_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "checkins_student_id_day_pk" PRIMARY KEY("student_id","day"),
	CONSTRAINT "mood_range" CHECK ("checkins"."mood" between 1 and 4)
);
--> statement-breakpoint
CREATE TABLE "crests" (
	"school_id" uuid PRIMARY KEY NOT NULL,
	"type" text NOT NULL,
	"data" "bytea" NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "games" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"class_id" uuid NOT NULL,
	"title" text NOT NULL,
	"questions" jsonb NOT NULL,
	"seconds" integer NOT NULL,
	"phase" text DEFAULT 'lobby' NOT NULL,
	"place" integer DEFAULT -1 NOT NULL,
	"asked_at" timestamp with time zone,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "game_phase" CHECK ("games"."phase" in ('lobby','ask','show','over'))
);
--> statement-breakpoint
CREATE TABLE "players" (
	"game_id" uuid NOT NULL,
	"student_id" uuid NOT NULL,
	CONSTRAINT "players_game_id_student_id_pk" PRIMARY KEY("game_id","student_id")
);
--> statement-breakpoint
CREATE TABLE "taps" (
	"game_id" uuid NOT NULL,
	"student_id" uuid NOT NULL,
	"place" integer NOT NULL,
	"choice" smallint NOT NULL,
	CONSTRAINT "taps_game_id_student_id_place_pk" PRIMARY KEY("game_id","student_id","place")
);
--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "motto" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "dye" text DEFAULT 'plum' NOT NULL;--> statement-breakpoint
ALTER TABLE "checkins" ADD CONSTRAINT "checkins_student_id_users_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "checkins" ADD CONSTRAINT "checkins_seen_by_users_id_fk" FOREIGN KEY ("seen_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crests" ADD CONSTRAINT "crests_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "games" ADD CONSTRAINT "games_class_id_classes_id_fk" FOREIGN KEY ("class_id") REFERENCES "public"."classes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "games" ADD CONSTRAINT "games_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "players" ADD CONSTRAINT "players_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "players" ADD CONSTRAINT "players_student_id_users_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "taps" ADD CONSTRAINT "taps_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "taps" ADD CONSTRAINT "taps_student_id_users_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "checkins_day_index" ON "checkins" USING btree ("day");--> statement-breakpoint
CREATE INDEX "games_class_id_index" ON "games" USING btree ("class_id");