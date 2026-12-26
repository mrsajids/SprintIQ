/**
 * An error that is safe to show the client. Services throw these;
 * the error middleware turns them into `{ message }` with the given status.
 * Anything else that is thrown becomes a 500 with a generic message.
 */
export class AppError extends Error {
    constructor(
        public readonly status: number,
        message: string
    ) {
        super(message);
        this.name = "AppError";
    }
}

export const badRequest = (message: string) => new AppError(400, message);
export const unauthorized = (message: string) => new AppError(401, message);
export const forbidden = (message: string) => new AppError(403, message);
export const notFound = (message: string) => new AppError(404, message);
export const conflict = (message: string) => new AppError(409, message);
