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
const PHOTO_FILE_PATTERN = /^[0-9a-f-]{36}\.(jpg|png|webp)$/;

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

export const isSupportedImageType = (mediaType: string): mediaType is SupportedImageType =>
    mediaType in EXTENSION_BY_TYPE;
