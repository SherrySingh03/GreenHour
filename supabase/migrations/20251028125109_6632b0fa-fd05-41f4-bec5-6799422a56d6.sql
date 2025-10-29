-- Create storage policies for trash-items bucket

-- Allow authenticated users to view their own uploaded images
CREATE POLICY "Users can view their own trash item photos" 
ON storage.objects 
FOR SELECT 
USING (
  bucket_id = 'trash-items' 
  AND auth.uid()::text = (storage.foldername(name))[1]
);

-- Allow authenticated users to upload their own images
CREATE POLICY "Users can upload their own trash item photos" 
ON storage.objects 
FOR INSERT 
WITH CHECK (
  bucket_id = 'trash-items' 
  AND auth.uid()::text = (storage.foldername(name))[1]
);

-- Allow authenticated users to update their own images
CREATE POLICY "Users can update their own trash item photos" 
ON storage.objects 
FOR UPDATE 
USING (
  bucket_id = 'trash-items' 
  AND auth.uid()::text = (storage.foldername(name))[1]
);

-- Allow authenticated users to delete their own images
CREATE POLICY "Users can delete their own trash item photos" 
ON storage.objects 
FOR DELETE 
USING (
  bucket_id = 'trash-items' 
  AND auth.uid()::text = (storage.foldername(name))[1]
);