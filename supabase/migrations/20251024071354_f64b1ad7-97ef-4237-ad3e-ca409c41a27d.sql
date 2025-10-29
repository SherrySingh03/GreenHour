-- Add organization field to profiles table
ALTER TABLE public.profiles
ADD COLUMN organization TEXT;