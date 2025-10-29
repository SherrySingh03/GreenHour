-- Enable realtime for collection_logs table
ALTER TABLE public.collection_logs REPLICA IDENTITY FULL;

-- Add the table to the realtime publication
ALTER PUBLICATION supabase_realtime ADD TABLE public.collection_logs;