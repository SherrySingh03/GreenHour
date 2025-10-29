-- Add event_id column to collection_logs table to link collections to events
ALTER TABLE public.collection_logs
ADD COLUMN event_id UUID REFERENCES public.events(id) ON DELETE SET NULL;

-- Add index for better query performance
CREATE INDEX idx_collection_logs_event_id ON public.collection_logs(event_id);