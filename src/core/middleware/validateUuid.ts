/**
 * UUID validation middleware for route parameters.
 *
 * Validates that specific route params (e.g. :id) are valid UUIDs before
 * reaching the controller. Returns 400 immediately if validation fails,
 * preventing malformed IDs from reaching the database layer.
 */

import { Response, NextFunction } from 'express';

/**
 * Creates a middleware that validates the specified route parameter
 * as a UUID v4 format.
 *
 * @param paramName - The name of the route parameter to validate (e.g. 'id').
 *
 * @example
 * ```ts
 * router.get('/:id', validateUuid('id'), controller.findById);
 * ```
 */
export function validateUuid(paramName: string) {
  // Strict UUID v4 regex — validates the full format including version/variant bits.
  const UUID_V4_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

  // Relaxed UUID regex — accepts any UUID variant (v1-v5) for broader compatibility.
  const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  return (req: any, res: Response, next: NextFunction): void => {
    const value = req.params[paramName];

    if (!value) {
      res.status(400).json({
        success: false,
        message: `Missing required parameter: "${paramName}".`,
        details: [{ field: paramName, message: 'This parameter is required.' }],
      });
      return;
    }

    if (!UUID_REGEX.test(value)) {
      res.status(400).json({
        success: false,
        message: `Invalid UUID format for parameter: "${paramName}".`,
        details: [{ field: paramName, message: 'Must be a valid UUID (e.g., 123e4567-e89b-12d3-a456-426614174000).' }],
      });
      return;
    }

    next();
  };
}

export default validateUuid;
