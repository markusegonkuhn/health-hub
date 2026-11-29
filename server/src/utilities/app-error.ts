/**
 * An error meant for the person using the app. It carries an i18n key instead
 * of a sentence; the PWA owns every visible text and translates the key.
 */
export class AppError extends Error {
    constructor(
        public readonly messageKey: string,
        public readonly statusCode: number = 400
    ) {
        super(messageKey);
    }
}
