-- Add organization column to events table
ALTER TABLE public.events
ADD COLUMN organization text;