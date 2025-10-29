-- Create a trigger to automatically sync organization name when organization_id changes
CREATE OR REPLACE FUNCTION public.sync_organization_name()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- If organization_id is set, get the organization name
  IF NEW.organization_id IS NOT NULL THEN
    SELECT name INTO NEW.organization
    FROM public.organizations
    WHERE id = NEW.organization_id;
  ELSE
    -- If organization_id is null, clear the organization name
    NEW.organization := NULL;
  END IF;
  
  RETURN NEW;
END;
$$;

-- Create trigger on profiles table
DROP TRIGGER IF EXISTS sync_organization_name_trigger ON public.profiles;

CREATE TRIGGER sync_organization_name_trigger
BEFORE INSERT OR UPDATE OF organization_id ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION public.sync_organization_name();

-- Update existing records to sync organization names
UPDATE public.profiles p
SET organization = o.name
FROM public.organizations o
WHERE p.organization_id = o.id
  AND (p.organization IS NULL OR p.organization != o.name);

-- Clear organization name where organization_id is null
UPDATE public.profiles
SET organization = NULL
WHERE organization_id IS NULL AND organization IS NOT NULL;