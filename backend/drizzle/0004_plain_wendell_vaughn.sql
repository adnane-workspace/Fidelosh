-- Preserve the former memberships for historical reference outside the active schema.
CREATE SCHEMA IF NOT EXISTS fidelosh_archive;
--> statement-breakpoint
ALTER TABLE public.staff_memberships SET SCHEMA fidelosh_archive;
--> statement-breakpoint
DELETE FROM public.sessions
WHERE user_id IN (SELECT id FROM public.users WHERE role = 'staff');
--> statement-breakpoint
-- Preserve actor IDs referenced by loyalty transactions and audit logs.
UPDATE public.users SET role = 'customer', active = false, updated_at = now()
WHERE role = 'staff';
