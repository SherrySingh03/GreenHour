-- Create storage bucket for trash item images
INSERT INTO storage.buckets (id, name, public)
VALUES ('trash-items', 'trash-items', true);

-- Create RLS policies for trash item images
CREATE POLICY "Anyone can view trash item images"
ON storage.objects
FOR SELECT
USING (bucket_id = 'trash-items');

CREATE POLICY "Super admins can upload trash item images"
ON storage.objects
FOR INSERT
WITH CHECK (
  bucket_id = 'trash-items' AND
  has_role(auth.uid(), 'super_admin'::app_role)
);

CREATE POLICY "Super admins can update trash item images"
ON storage.objects
FOR UPDATE
USING (
  bucket_id = 'trash-items' AND
  has_role(auth.uid(), 'super_admin'::app_role)
);

CREATE POLICY "Super admins can delete trash item images"
ON storage.objects
FOR DELETE
USING (
  bucket_id = 'trash-items' AND
  has_role(auth.uid(), 'super_admin'::app_role)
);