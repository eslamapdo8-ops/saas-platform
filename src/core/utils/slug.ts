/**
 * Slug generation and validation utilities for the SaaS platform.
 *
 * Slugs are used in tenant subdomains, resource identifiers, and SEO-friendly
 * URL segments. The generator normalises free-form text into a URL-safe
 * slug format; the validator ensures a slug conforms to the expected pattern.
 */

/** Pattern a valid slug must match: lowercase alphanumeric segments separated by hyphens. */
const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Converts arbitrary text into a URL-safe slug.
 *
 * Normalisation steps:
 * 1. Trim whitespace.
 * 2. Lowercase all characters.
 * 3. Replace spaces and non-alphanumeric characters with hyphens.
 * 4. Collapse consecutive hyphens into a single hyphen.
 * 5. Remove leading and trailing hyphens.
 *
 * @param text - The raw input text.
 * @returns A normalised slug string.
 */
export function generateSlug(text: string): string {
  return text
    .trim()
    .toLowerCase()
    // Replace any character that is NOT a-z, 0-9, or a space with a hyphen.
    .replace(/[^a-z0-9\s-]/g, '-')
    // Convert spaces to hyphens.
    .replace(/\s+/g, '-')
    // Collapse consecutive hyphens into a single hyphen.
    .replace(/-+/g, '-')
    // Strip leading and trailing hyphens.
    .replace(/^-+|-+$/g, '');
}

/**
 * Checks whether a string is a valid slug.
 *
 * A valid slug consists of one or more lowercase alphanumeric segments
 * separated by single hyphens (e.g., `my-tenant`, `app-v2`).
 *
 * @param slug - The string to validate.
 * @returns `true` if the slug matches the expected format, `false` otherwise.
 */
export function isSlugValid(slug: string): boolean {
  return SLUG_REGEX.test(slug);
}

export default { generateSlug, isSlugValid };
