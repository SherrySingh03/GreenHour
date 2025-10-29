-- Update existing user_roles records with full_name from profiles
UPDATE public.user_roles ur
SET full_name = p.full_name
FROM public.profiles p
WHERE ur.user_id = p.id;

-- Create a trigger function to automatically populate full_name when a new role is inserted
CREATE OR REPLACE FUNCTION public.populate_user_role_full_name()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  -- Get full_name from profiles table
  SELECT full_name INTO NEW.full_name
  FROM public.profiles
  WHERE id = NEW.user_id;
  
  RETURN NEW;
END;
$$;

-- Create trigger to populate full_name on insert
CREATE TRIGGER populate_full_name_on_role_insert
BEFORE INSERT ON public.user_roles
FOR EACH ROW
EXECUTE FUNCTION public.populate_user_role_full_name();