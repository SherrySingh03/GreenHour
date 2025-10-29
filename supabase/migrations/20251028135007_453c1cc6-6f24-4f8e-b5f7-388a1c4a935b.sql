-- Allow super admins to view all approved collection logs for leaderboard
CREATE POLICY "Super admins can view all approved logs"
ON public.collection_logs
FOR SELECT
TO authenticated
USING (
  status = 'approved' 
  AND has_role(auth.uid(), 'super_admin'::app_role)
);