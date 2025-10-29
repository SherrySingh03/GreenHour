-- Enable realtime for profiles table (REPLICA IDENTITY only)
ALTER TABLE public.profiles REPLICA IDENTITY FULL;