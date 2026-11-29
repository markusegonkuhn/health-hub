import { Router } from 'express';
import multer from 'multer';
import { requireAuth } from '../auth/auth.middleware';
import {
    createBloodPressureReading,
    deleteBloodPressureReading,
    getBloodPressureSummary,
    listBloodPressureReadings,
    recognizeBloodPressurePhoto,
    sendBloodPressurePhoto,
    updateBloodPressureReading
} from './blood-pressure.controller';

/** Phone photos are resized in the PWA first; this only stops abuse. */
const MAX_PHOTO_BYTES = 8 * 1024 * 1024;

const photoUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_PHOTO_BYTES } });

export const bloodPressureRouter = Router();

bloodPressureRouter.use(requireAuth);
bloodPressureRouter.get('/', listBloodPressureReadings);
bloodPressureRouter.get('/summary', getBloodPressureSummary);
bloodPressureRouter.post('/', createBloodPressureReading);
bloodPressureRouter.post('/recognize', photoUpload.single('photo'), recognizeBloodPressurePhoto);
bloodPressureRouter.get('/photos/:photoFile', sendBloodPressurePhoto);
bloodPressureRouter.patch('/:readingId', updateBloodPressureReading);
bloodPressureRouter.delete('/:readingId', deleteBloodPressureReading);
