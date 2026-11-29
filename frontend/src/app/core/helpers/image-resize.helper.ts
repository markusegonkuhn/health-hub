/**
 * Phone photos are 3–8 MB. The display digits stay sharp at 1600 px, which
 * keeps the upload and the vision request small.
 */
const MAX_EDGE_PX = 1600;
const JPEG_QUALITY = 0.85;

export const resizePhotoForUpload = async (file: File): Promise<Blob> => {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_EDGE_PX / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Encoding failed'))), 'image/jpeg', JPEG_QUALITY),
  );
};
