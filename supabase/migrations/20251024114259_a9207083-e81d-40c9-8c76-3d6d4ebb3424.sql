-- Enable real-time for trash_items table
ALTER TABLE public.trash_items REPLICA IDENTITY FULL;

-- Add trash_items to real-time publication if not already added
ALTER PUBLICATION supabase_realtime ADD TABLE public.trash_items;