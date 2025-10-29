-- Add end_date column to events table
ALTER TABLE public.events 
ADD COLUMN end_date date;

-- Update existing events to have end_date same as event_date (temporary fix for existing data)
UPDATE public.events 
SET end_date = event_date 
WHERE end_date IS NULL;

-- Make end_date NOT NULL after updating existing records
ALTER TABLE public.events 
ALTER COLUMN end_date SET NOT NULL;