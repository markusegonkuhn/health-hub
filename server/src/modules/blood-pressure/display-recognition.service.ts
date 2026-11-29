import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { z } from 'zod/v4';
import { appConfig, isPhotoRecognitionEnabled } from '../../config/app.config';
import { RecognizedValues } from '../../models/blood-pressure-reading.model';
import { AppError } from '../../utilities/app-error';
import { logger } from '../../utilities/logger';

const MAX_OUTPUT_TOKENS = 2000;
const FALLBACK_BETA = 'server-side-fallback-2026-07-01';

/** Values outside these ranges are a misread, not a measurement. */
const PLAUSIBLE_RANGES = {
    systolic: { min: 60, max: 260 },
    diastolic: { min: 30, max: 160 },
    pulse: { min: 30, max: 220 }
} as const;

const displayValuesSchema = z.object({
    systolic: z.number().int().nullable(),
    diastolic: z.number().int().nullable(),
    pulse: z.number().int().nullable()
});

const RECOGNITION_PROMPT = [
    'The photo shows the display of an upper-arm blood pressure monitor (seven-segment digits).',
    'Read the three numbers: systolic (top, mmHg), diastolic (middle, mmHg) and pulse (bottom, per minute).',
    'Ignore date, time, memory slot and user number. Use null for any value you cannot read with certainty;',
    'never guess a digit.'
].join(' ');

export type SupportedImageType = 'image/jpeg' | 'image/png' | 'image/webp';

let client: Anthropic | null = null;
const getClient = (): Anthropic => {
    client ??= new Anthropic({ apiKey: appConfig.anthropic.apiKey });
    return client;
};

const withinRange = (value: number | null, range: { min: number; max: number }): number | null =>
    value !== null && value >= range.min && value <= range.max ? value : null;

/**
 * Reads systolic, diastolic and pulse from a display photo. The result is a
 * proposal only: the PWA always shows it in an editable confirmation step.
 */
export const recognizeDisplayValues = async (
    image: Buffer,
    mediaType: SupportedImageType
): Promise<RecognizedValues> => {
    if (!isPhotoRecognitionEnabled()) {
        throw new AppError('bloodPressure.recognitionDisabled', 503);
    }

    try {
        const response = await getClient().beta.messages.parse({
            model: appConfig.anthropic.model,
            max_tokens: MAX_OUTPUT_TOKENS,
            betas: [FALLBACK_BETA],
            fallbacks: 'default',
            output_config: { effort: 'low', format: betaZodOutputFormat(displayValuesSchema) },
            messages: [
                {
                    role: 'user',
                    content: [
                        {
                            type: 'image',
                            source: { type: 'base64', media_type: mediaType, data: image.toString('base64') }
                        },
                        { type: 'text', text: RECOGNITION_PROMPT }
                    ]
                }
            ]
        });

        const parsed = response.parsed_output;
        if (response.stop_reason === 'refusal' || !parsed) {
            throw new AppError('bloodPressure.recognitionFailed', 422);
        }
        return {
            systolic: withinRange(parsed.systolic, PLAUSIBLE_RANGES.systolic),
            diastolic: withinRange(parsed.diastolic, PLAUSIBLE_RANGES.diastolic),
            pulse: withinRange(parsed.pulse, PLAUSIBLE_RANGES.pulse)
        };
    } catch (error) {
        if (error instanceof AppError) {
            throw error;
        }
        if (error instanceof Anthropic.APIError) {
            logger.error(`Display recognition failed (${error.status})`, error.message);
            throw new AppError('bloodPressure.recognitionFailed', 502);
        }
        throw error;
    }
};
