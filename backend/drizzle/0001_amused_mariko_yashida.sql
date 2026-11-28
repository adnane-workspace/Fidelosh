CREATE TABLE "subscription_plans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "subscription_plans_code_unique" UNIQUE("code")
);
--> statement-breakpoint
INSERT INTO subscription_plans (code,name) VALUES ('starter','Essentiel'),('pro','Professionnel');
--> statement-breakpoint
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_plan_subscription_plans_code_fk" FOREIGN KEY ("plan") REFERENCES "public"."subscription_plans"("code") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE loyalty_cards ADD CONSTRAINT loyalty_cards_balance_nonnegative CHECK (balance >= 0);
--> statement-breakpoint
ALTER TABLE loyalty_programs ADD CONSTRAINT loyalty_programs_config_valid CHECK (kind IN ('points','stamps') AND spend_minor > 0);
--> statement-breakpoint
ALTER TABLE rewards ADD CONSTRAINT rewards_cost_positive CHECK (cost > 0);
--> statement-breakpoint
CREATE FUNCTION protect_loyalty_history() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Loyalty history is immutable' USING ERRCODE = '55000';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER immutable_loyalty_transactions BEFORE UPDATE OR DELETE ON loyalty_transactions
FOR EACH ROW EXECUTE FUNCTION protect_loyalty_history();
--> statement-breakpoint
CREATE TRIGGER immutable_reward_redemptions BEFORE UPDATE OR DELETE ON reward_redemptions
FOR EACH ROW EXECUTE FUNCTION protect_loyalty_history();
--> statement-breakpoint
CREATE FUNCTION touch_wallet_pass() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE wallet_passes SET updated_at = GREATEST(clock_timestamp(), updated_at + interval '1 microsecond') WHERE id = NEW.pass_id;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER wallet_pass_changed AFTER INSERT ON wallet_sync_jobs FOR EACH ROW EXECUTE FUNCTION touch_wallet_pass();
