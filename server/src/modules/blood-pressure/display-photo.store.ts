import { randomUUID } from 'crypto';
import { promises as fs } from 'fs';
import path from 'path';
import { appConfig } from '../../config/app.config';
import { AppError } from '../../utilities/app-error';
import { SupportedImageType } from './display-recognition.service';

const EXTENSION_BY_TYPE: Record<SupportedImageType, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp'
};

/** Generated names only; anything else could escape the photo directory. */
export const PHOTO_FILE_PATTERN = /^[0-9a-f-]{36}\.(jpg|png|webp)$/;

const JPEG_SIGNATURE = [0xff, 0xd8, 0xff];
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const RIFF_SIGNATURE = [0x52, 0x49, 0x46, 0x46];
const WEBP_SIGNATURE = [0x57, 0x45, 0x42, 0x50];
const WEBP_SIGNATURE_OFFSET = 8;

const startsWith = (image: Buffer, signature: number[], offset = 0): boolean =>
    signature.every((byte, index) => image[offset + index] === byte);

/** The type the bytes really have; the client's declared mimetype is not trusted. */
export const detectImageType = (image: Buffer): SupportedImageType | null => {
    if (startsWith(image, JPEG_SIGNATURE)) {
        return 'image/jpeg';
    }
    if (startsWith(image, PNG_SIGNATURE)) {
        return 'image/png';
    }
    if (startsWith(image, RIFF_SIGNATURE) && startsWith(image, WEBP_SIGNATURE, WEBP_SIGNATURE_OFFSET)) {
        return 'image/webp';
    }
    return null;
};

export const storeDisplayPhoto = async (image: Buffer, mediaType: SupportedImageType): Promise<string> => {
    await fs.mkdir(appConfig.photoDirectory, { recursive: true });
    const fileName = `${randomUUID()}.${EXTENSION_BY_TYPE[mediaType]}`;
    await fs.writeFile(path.join(appConfig.photoDirectory, fileName), image);
    return fileName;
};

export const resolveDisplayPhotoPath = (fileName: string): string => {
    if (!PHOTO_FILE_PATTERN.test(fileName)) {
        throw new AppError('bloodPressure.photoNotFound', 404);
    }
    return path.join(appConfig.photoDirectory, fileName);
};

/** Health data: a deleted reading takes its photo with it. A missing file is fine. */
export const deleteDisplayPhoto = async (fileName: string): Promise<void> => {
    try {
        await fs.unlink(resolveDisplayPhotoPath(fileName));
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT' && !(error instanceof AppError)) {
            throw error;
        }
    }
};

/**
 * Removes photos no reading refers to (a recognition abandoned before saving),
 * once they are older than `minimumAgeMs`. Returns how many were removed.
 */
export const removeUnreferencedPhotos = async (referencedFiles: Set<string>, minimumAgeMs: number): Promise<number> => {
    let fileNames: string[];
    try {
        fileNames = await fs.readdir(appConfig.photoDirectory);
    } catch {
        return 0;
    }
    const cutoff = Date.now() - minimumAgeMs;
    let removed = 0;
    for (const fileName of fileNames) {
        if (!PHOTO_FILE_PATTERN.test(fileName) || referencedFiles.has(fileName)) {
            continue;
        }
        const { mtimeMs } = await fs.stat(path.join(appConfig.photoDirectory, fileName));
        if (mtimeMs < cutoff) {
            await deleteDisplayPhoto(fileName);
            removed += 1;
        }
    }
    return removed;
};
