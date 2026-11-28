ALTER TABLE "loyalty_transactions" ADD COLUMN "reward_name" text;
--> statement-breakpoint
ALTER TABLE loyalty_transactions DISABLE TRIGGER immutable_loyalty_transactions;
--> statement-breakpoint
UPDATE loyalty_transactions AS t SET reward_name = r.name FROM rewards AS r WHERE r.id = t.reward_id;
--> statement-breakpoint
ALTER TABLE loyalty_transactions ENABLE TRIGGER immutable_loyalty_transactions;
