import mongoose from 'mongoose';
import { appConfig } from './app.config';
import { logger } from '../utilities/logger';

export const connectDatabase = async (): Promise<void> => {
    mongoose.set('strictQuery', true);
    await mongoose.connect(appConfig.mongoUri);
    logger.info(`Connected to MongoDB (${mongoose.connection.name})`);
};
