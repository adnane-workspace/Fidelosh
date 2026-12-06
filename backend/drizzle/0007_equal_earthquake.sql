CREATE TABLE "purchase_receipts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"business_id" uuid NOT NULL,
	"card_id" uuid NOT NULL,
	"image" "bytea" NOT NULL,
	"image_type" text NOT NULL,
	"image_hash" text NOT NULL,
	"detected_amount" integer,
	"approved_amount" integer,
	"status" text DEFAULT 'pending' NOT NULL,
	"reason" text,
	"transaction_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reviewed_at" timestamp with time zone,
	CONSTRAINT "purchase_receipts_transaction_id_unique" UNIQUE("transaction_id"),
	CONSTRAINT "purchase_receipts_business_id_image_hash_unique" UNIQUE("business_id","image_hash"),
	CONSTRAINT "purchase_receipts_valid_status" CHECK (status in ('pending', 'approved', 'rejected'))
);
--> statement-breakpoint
ALTER TABLE "purchase_receipts" ADD CONSTRAINT "purchase_receipts_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_receipts" ADD CONSTRAINT "purchase_receipts_card_id_loyalty_cards_id_fk" FOREIGN KEY ("card_id") REFERENCES "public"."loyalty_cards"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_receipts" ADD CONSTRAINT "purchase_receipts_transaction_id_loyalty_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."loyalty_transactions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "purchase_receipts_card_id_created_at_index" ON "purchase_receipts" USING btree ("card_id","created_at");--> statement-breakpoint
CREATE INDEX "purchase_receipts_business_id_status_created_at_index" ON "purchase_receipts" USING btree ("business_id","status","created_at");