-- Add status column to events table
ALTER TABLE public.events 
ADD COLUMN status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'cancelled'));

-- Create index on status for better query performance
CREATE INDEX idx_events_status ON public.events(status);