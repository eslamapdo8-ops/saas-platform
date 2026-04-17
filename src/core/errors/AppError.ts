/**
 * Custom application error class for consistent error handling across the platform.
 *
 * Extends the native Error class with HTTP status codes, an operational flag
 * to distinguish expected errors from unexpected ones, and optional validation
 * detail arrays for structured error responses.
 */

export class AppError extends Error {
  /** HTTP status code associated with this error */
  public readonly statusCode: number;

  /**
   * Indicates whether this error is operational (i.e., expected and safe to expose to clients).
   * Non-operational errors represent unexpected failures and should be hidden in production.
   */
  public readonly isOperational: boolean;

  /** Optional array of field-level validation errors */
  public readonly details?: Array<{ field: string; message: string }>;

  constructor(
    message: string,
    statusCode: number = 500,
    details?: Array<{ field: string; message: string }>,
  ) {
    super(message);

    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.isOperational = true;
    this.details = details;

    // Maintain proper stack trace in V8 environments (Node.js)
    Error.captureStackTrace(this, this.constructor);
  }

  // ─── Static Factory Helpers ───────────────────────────────────────────────

  /** 400 Bad Request – The request was malformed or failed validation. */
  public static badRequest(
    message: string = 'Bad Request',
    details?: Array<{ field: string; message: string }>,
  ): AppError {
    return new AppError(message, 400, details);
  }

  /** 401 Unauthorized – Authentication is required or has failed. */
  public static unauthorized(message: string = 'Unauthorized'): AppError {
    return new AppError(message, 401);
  }

  /** 403 Forbidden – The authenticated user lacks permission. */
  public static forbidden(message: string = 'Forbidden'): AppError {
    return new AppError(message, 403);
  }

  /** 404 Not Found – The requested resource does not exist. */
  public static notFound(message: string = 'Not Found'): AppError {
    return new AppError(message, 404);
  }

  /** 409 Conflict – The request conflicts with the current state. */
  public static conflict(
    message: string = 'Conflict',
    details?: Array<{ field: string; message: string }>,
  ): AppError {
    return new AppError(message, 409, details);
  }

  /** 429 Too Many Requests – Rate limit has been exceeded. */
  public static tooManyRequests(
    message: string = 'Too Many Requests',
  ): AppError {
    return new AppError(message, 429);
  }

  /** 500 Internal Server Error – An unexpected server-side failure. */
  public static internal(message: string = 'Internal Server Error'): AppError {
    return new AppError(message, 500);
  }
}

export default AppError;
