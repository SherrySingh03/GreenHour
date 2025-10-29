-- Update RLS policies on user_roles to allow super_admins to manage roles

-- Drop existing policy for managing roles
DROP POLICY IF EXISTS "Admins can manage roles" ON public.user_roles;

-- Create new policy that allows both admins and super_admins to manage roles
CREATE POLICY "Admins and super admins can manage roles"
ON public.user_roles
FOR ALL
USING (
  has_role(auth.uid(), 'admin'::app_role) OR 
  has_role(auth.uid(), 'super_admin'::app_role)
);

-- Drop and recreate the view all roles policy to include super_admins
DROP POLICY IF EXISTS "Admins can view all roles" ON public.user_roles;

CREATE POLICY "Admins and super admins can view all roles"
ON public.user_roles
FOR SELECT
USING (
  has_role(auth.uid(), 'admin'::app_role) OR 
  has_role(auth.uid(), 'super_admin'::app_role)
);