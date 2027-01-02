/**
 * An error that is safe to show the client. Services throw these;
 * the error middleware turns them into `{ message, code? }` with the given status.
 * Anything else that is thrown becomes a 500 with a generic message.
 */
export class AppError extends Error {
    constructor(
        public readonly status: number,
        message: string,
        /** Lets the client react to one specific error without matching its text. */
        public readonly code?: string
    ) {
        super(message);
        this.name = "AppError";
    }
}

export const badRequest = (message: string) => new AppError(400, message);
export const unauthorized = (message: string) => new AppError(401, message);
export const forbidden = (message: string, code?: string) => new AppError(403, message, code);
export const notFound = (message: string) => new AppError(404, message);
export const conflict = (message: string) => new AppError(409, message);
export const tooManyRequests = (message: string) => new AppError(429, message);
export const unavailable = (message: string) => new AppError(503, message);
