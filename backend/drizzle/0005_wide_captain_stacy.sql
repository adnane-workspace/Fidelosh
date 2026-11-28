ALTER TABLE loyalty_cards ADD COLUMN business_id uuid;
--> statement-breakpoint
ALTER TABLE loyalty_cards ADD COLUMN archived_at timestamp with time zone;
--> statement-breakpoint
UPDATE loyalty_cards AS c SET business_id = p.business_id
FROM loyalty_programs AS p WHERE p.id = c.program_id AND p.tenant_id = c.tenant_id;
--> statement-breakpoint
ALTER TABLE loyalty_cards ALTER COLUMN business_id SET NOT NULL;
--> statement-breakpoint
WITH ranked AS (
  SELECT c.id, row_number() OVER (
    PARTITION BY c.business_id, c.user_id ORDER BY p.active DESC, c.created_at, c.id
  ) AS position
  FROM loyalty_cards AS c JOIN loyalty_programs AS p ON p.id = c.program_id
), archived AS (
  UPDATE loyalty_cards AS c SET archived_at = now(), updated_at = now()
  FROM ranked AS r WHERE c.id = r.id AND r.position > 1
  RETURNING c.id
)
INSERT INTO wallet_sync_jobs (pass_id)
SELECT w.id FROM wallet_passes AS w JOIN archived AS a ON w.card_id = a.id;
--> statement-breakpoint
ALTER TABLE loyalty_programs ADD CONSTRAINT loyalty_programs_tenant_id_business_id_id_unique UNIQUE (tenant_id, business_id, id);
--> statement-breakpoint
ALTER TABLE loyalty_cards DROP CONSTRAINT loyalty_cards_tenant_id_program_id_loyalty_programs_tenant_id_id_fk;
--> statement-breakpoint
ALTER TABLE loyalty_cards ADD CONSTRAINT loyalty_cards_tenant_id_business_id_program_id_loyalty_programs_tenant_id_business_id_id_fk
FOREIGN KEY (tenant_id, business_id, program_id) REFERENCES loyalty_programs (tenant_id, business_id, id);
--> statement-breakpoint
CREATE UNIQUE INDEX loyalty_cards_business_id_user_id_index ON loyalty_cards (business_id, user_id) WHERE archived_at IS NULL;
