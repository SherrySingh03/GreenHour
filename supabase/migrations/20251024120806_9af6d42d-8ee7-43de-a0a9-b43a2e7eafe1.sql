-- Add RLS policy to allow super admins to update any profile
CREATE POLICY "Super admins can update any profile"
ON public.profiles
FOR UPDATE
USING (has_role(auth.uid(), 'super_admin'::app_role));