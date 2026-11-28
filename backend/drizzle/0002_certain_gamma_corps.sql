ALTER TABLE "wallet_sync_jobs" ALTER COLUMN "pass_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "wallet_sync_jobs" ADD COLUMN "program_id" uuid;--> statement-breakpoint
ALTER TABLE "loyalty_programs" ADD COLUMN "google_class_id" text;--> statement-breakpoint
ALTER TABLE "wallet_sync_jobs" ADD CONSTRAINT "wallet_sync_jobs_program_id_loyalty_programs_id_fk" FOREIGN KEY ("program_id") REFERENCES "public"."loyalty_programs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loyalty_programs" ADD CONSTRAINT "loyalty_programs_google_class_id_unique" UNIQUE("google_class_id");
--> statement-breakpoint
ALTER TABLE wallet_sync_jobs ADD CONSTRAINT wallet_sync_jobs_single_target CHECK (num_nonnulls(pass_id, program_id) = 1);
