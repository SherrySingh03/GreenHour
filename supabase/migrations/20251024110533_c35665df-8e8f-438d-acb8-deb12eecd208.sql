-- Create trash_items table for managing collectible items
CREATE TABLE IF NOT EXISTS public.trash_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  category text NOT NULL,
  points integer NOT NULL DEFAULT 0,
  icon_name text,
  image_url text,
  is_active boolean DEFAULT true,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.trash_items ENABLE ROW LEVEL SECURITY;

-- Everyone can view active items
CREATE POLICY "Everyone can view active items"
ON public.trash_items
FOR SELECT
USING (is_active = true);

-- Super admins can manage items
CREATE POLICY "Super admins can manage items"
ON public.trash_items
FOR ALL
USING (has_role(auth.uid(), 'super_admin'));

-- Add trigger for updated_at
CREATE TRIGGER update_trash_items_updated_at
BEFORE UPDATE ON public.trash_items
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Insert default trash items
INSERT INTO public.trash_items (name, category, points, icon_name, is_active) VALUES
('Plastic Bottles', 'plastic', 5, 'Container', true),
('Paper/Cardboard', 'paper', 3, 'Package', true),
('Metal Cans', 'metal', 4, 'Recycle', true),
('Glass Items', 'glass', 4, 'Container', true),
('Organic Waste', 'organic', 2, 'Leaf', true),
('E-Waste', 'electronic', 10, 'Trash2', true),
('Other Items', 'other', 3, 'Package', true);