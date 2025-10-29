-- Allow users to view roles of users in their organization
CREATE POLICY "Users can view roles in their organization"
ON public.user_roles
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM public.profiles p1
    JOIN public.profiles p2 ON p1.organization_id = p2.organization_id
    WHERE p1.id = auth.uid()
      AND p2.id = user_roles.user_id
      AND p1.organization_id IS NOT NULL
  )
);