/**
 * Domain-level error carrying an HTTP status and a stable machine code. The
 * Elysia error handler maps these to a consistent JSON body. Throwing these
 * from anywhere in a request keeps status-code logic explicit and centralized.
 */
export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export const Unauthorized = (message = "Authentication required") =>
  new AppError(401, "UNAUTHENTICATED", message);

export const Forbidden = (message = "You do not have access to this resource") =>
  new AppError(403, "FORBIDDEN", message);

export const NotFound = (message = "Resource not found") =>
  new AppError(404, "NOT_FOUND", message);

export const BadRequest = (message = "Invalid request") =>
  new AppError(400, "BAD_REQUEST", message);
