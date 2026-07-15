import cloudinary from "../config/cloudinary";
import { CloudinaryFileInfo } from "../types";

/**
 * Uploads a PDF buffer to Cloudinary under a dedicated folder so files
 * stay organized and easy to audit. Only metadata is ever persisted to
 * Firestore - the file itself lives exclusively in Cloudinary.
 */
export const uploadPdfBuffer = (
  buffer: Buffer,
  originalFilename: string,
  folder = "srms/results"
): Promise<CloudinaryFileInfo> => {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        resource_type: "raw",
        folder,
        use_filename: true,
        unique_filename: true,
        filename_override: originalFilename,
      },
      (error, result) => {
        if (error || !result) {
          return reject(error ?? new Error("Cloudinary upload failed"));
        }
        resolve({
          public_id: result.public_id,
          secure_url: result.secure_url,
          bytes: result.bytes,
          original_filename: originalFilename,
          created_at: result.created_at,
        });
      }
    );
    stream.end(buffer);
  });
};

export const deleteFile = async (publicId: string): Promise<void> => {
  await cloudinary.uploader.destroy(publicId, { resource_type: "raw" });
};
