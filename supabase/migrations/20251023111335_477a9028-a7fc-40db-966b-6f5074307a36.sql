-- Add items column to support multiple items in a single collection log
ALTER TABLE public.collection_logs
ADD COLUMN items JSONB;

-- Make existing columns nullable for flexibility
ALTER TABLE public.collection_logs
ALTER COLUMN item_type DROP NOT NULL,
ALTER COLUMN quantity DROP NOT NULL,
ALTER COLUMN points DROP NOT NULL;

-- Add comment explaining the structure
COMMENT ON COLUMN public.collection_logs.items IS 'Array of items in format: [{item_type: string, quantity: number, points: number}]. When present, this takes precedence over individual item_type/quantity/points columns.';