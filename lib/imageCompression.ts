/**
 * Compresses an image file to reduce storage size
 * @param file - The image file to compress
 * @param maxWidth - Maximum width of the compressed image (default: 800)
 * @param quality - JPEG quality (0-1, default: 0.65)
 * @returns Compressed image as a Blob
 */
export const compressImage = async (
  file: File,
  maxWidth: number = 800,
  quality: number = 0.65
): Promise<Blob> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    
    reader.onload = (e) => {
      const img = new Image();
      
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        
        if (!ctx) {
          reject(new Error('Failed to get canvas context'));
          return;
        }
        
        // Calculate new dimensions while maintaining aspect ratio
        let width = img.width;
        let height = img.height;
        
        if (width > maxWidth) {
          height = (height * maxWidth) / width;
          width = maxWidth;
        }
        
        canvas.width = width;
        canvas.height = height;
        
        // Draw and compress
        ctx.drawImage(img, 0, 0, width, height);
        
        canvas.toBlob(
          (blob) => {
            if (blob) {
              resolve(blob);
            } else {
              reject(new Error('Failed to compress image'));
            }
          },
          'image/jpeg',
          quality
        );
      };
      
      img.onerror = () => reject(new Error('Failed to load image'));
      img.src = e.target?.result as string;
    };
    
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
};

/**
 * Uploads a compressed image to Supabase Storage
 * @param file - The image file to upload
 * @param userId - User ID for the file path
 * @param supabase - Supabase client instance
 * @returns Public URL of the uploaded image
 */
export const uploadCompressedImage = async (
  file: File,
  userId: string,
  supabase: any
): Promise<string> => {
  // Compress the image
  const compressedBlob = await compressImage(file);
  
  // Generate unique filename
  const timestamp = Date.now();
  const randomId = Math.random().toString(36).substring(7);
  const fileName = `${userId}/${timestamp}-${randomId}.jpg`;
  
  // Upload to storage
  const { data, error } = await supabase.storage
    .from('trash-items')
    .upload(fileName, compressedBlob, {
      contentType: 'image/jpeg',
      cacheControl: '3600',
      upsert: false
    });
  
  if (error) {
    throw new Error(`Failed to upload image: ${error.message}`);
  }
  
  // Get public URL
  const { data: { publicUrl } } = supabase.storage
    .from('trash-items')
    .getPublicUrl(fileName);
  
  return publicUrl;
};
