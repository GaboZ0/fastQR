-- Keep the user-status helper available to RLS policies without exposing it as a public RPC.
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;

CREATE OR REPLACE FUNCTION private.is_user_active()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = (SELECT auth.uid())
      AND is_suspended = false
  );
$$;

REVOKE ALL ON FUNCTION private.is_user_active() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.is_user_active() TO authenticated, service_role;

ALTER POLICY "Users can delete their own QR history"
  ON public.qr_history
  USING (((SELECT auth.uid()) = user_id) AND (SELECT private.is_user_active()));

ALTER POLICY "Users can insert their own QR history"
  ON public.qr_history
  WITH CHECK (((SELECT auth.uid()) = user_id) AND (SELECT private.is_user_active()));

ALTER POLICY "Users can update their own QR history"
  ON public.qr_history
  USING (((SELECT auth.uid()) = user_id) AND (SELECT private.is_user_active()))
  WITH CHECK (((SELECT auth.uid()) = user_id) AND (SELECT private.is_user_active()));

ALTER POLICY "Users can view their own QR history"
  ON public.qr_history
  USING (((SELECT auth.uid()) = user_id) AND (SELECT private.is_user_active()));

ALTER POLICY "Users can update their own name"
  ON public.profiles
  USING (((SELECT auth.uid()) = id) AND (SELECT private.is_user_active()))
  WITH CHECK (((SELECT auth.uid()) = id) AND (SELECT private.is_user_active()));

ALTER POLICY "Users can view their own profile"
  ON public.profiles
  USING (((SELECT auth.uid()) = id) AND (SELECT private.is_user_active()));

ALTER POLICY "Active users can delete their own short links"
  ON public.short_links
  USING (((SELECT auth.uid()) = user_id) AND (SELECT private.is_user_active()));

ALTER POLICY "Active users can view their own short links"
  ON public.short_links
  USING (((SELECT auth.uid()) = user_id) AND (SELECT private.is_user_active()));

DROP FUNCTION public.is_user_active();

-- Add indexes for the account-deletion tombstone foreign keys.
CREATE INDEX IF NOT EXISTS idx_credit_lots_deletion_ref
  ON public.credit_lots (deletion_ref);
CREATE INDEX IF NOT EXISTS idx_credit_orders_deletion_ref
  ON public.credit_orders (deletion_ref);
CREATE INDEX IF NOT EXISTS idx_credit_refund_requests_deletion_ref
  ON public.credit_refund_requests (deletion_ref);
CREATE INDEX IF NOT EXISTS idx_credit_transactions_deletion_ref
  ON public.credit_transactions (deletion_ref);
CREATE INDEX IF NOT EXISTS idx_donation_orders_deletion_ref
  ON public.donation_orders (deletion_ref);
CREATE INDEX IF NOT EXISTS idx_premium_payments_deletion_ref
  ON public.premium_payments (deletion_ref);
CREATE INDEX IF NOT EXISTS idx_premium_subscriptions_deletion_ref
  ON public.premium_subscriptions (deletion_ref);
