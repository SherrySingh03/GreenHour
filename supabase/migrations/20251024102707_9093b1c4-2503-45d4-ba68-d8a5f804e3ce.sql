-- Add full_name column to user_roles table
ALTER TABLE public.user_roles 
ADD COLUMN full_name TEXT;