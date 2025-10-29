-- Allow volunteers to view approved collection logs from their organization for leaderboard
CREATE POLICY "Users can view approved logs in their organization"
ON public.collection_logs
FOR SELECT
TO authenticated
USING (
  status = 'approved' 
  AND EXISTS (
    SELECT 1
    FROM public.profiles p1
    JOIN public.profiles p2 ON p1.organization = p2.organization
    WHERE p1.id = auth.uid()
      AND p2.id = collection_logs.user_id
      AND p1.organization IS NOT NULL
  )
);