import { Prisma } from "../generated/prisma/client.js";

/** A unique constraint was hit: another row already has this value. */
export const isUniqueViolation = (error: unknown) =>
    error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
