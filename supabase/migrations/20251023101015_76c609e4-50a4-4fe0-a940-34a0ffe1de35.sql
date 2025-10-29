-- Drop the policy that allows users to insert their own role
DROP POLICY IF EXISTS "Users can insert own role on signup" ON public.user_roles;

-- Create a function to automatically assign volunteer role on signup
CREATE OR REPLACE FUNCTION public.handle_new_user_role()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Insert default volunteer role for new users
  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'volunteer');
  RETURN NEW;
END;
$$;

-- Create trigger to automatically assign role when user signs up
CREATE TRIGGER on_auth_user_created_role
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user_role();