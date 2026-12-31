/** Paper uploads (carrier documents, load papers): PDF, JPG or PNG up to 5 MB, sent as base64. */
export const UPLOAD_MEDIA: Record<string, 'application/pdf' | 'image/png' | 'image/jpeg'> = { 'application/pdf': 'application/pdf', 'image/png': 'image/png', 'image/jpeg': 'image/jpeg' };
export const UPLOAD_ACCEPT = 'application/pdf,image/png,image/jpeg';
export const MAX_UPLOAD_BYTES = 5_000_000;

/** Why the file cannot be uploaded, or null. */
export const uploadProblem = (file: File) => !UPLOAD_MEDIA[file.type] ? 'Upload a PDF, JPG or PNG file.' : file.size > MAX_UPLOAD_BYTES ? 'Files can be at most 5 MB.' : null;

export const readBase64 = (file: File) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
  reader.onerror = () => reject(new Error('The file could not be read.'));
  reader.readAsDataURL(file);
});
