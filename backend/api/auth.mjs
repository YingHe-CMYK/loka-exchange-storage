import { ApiError } from './errors.mjs';

/**
 * Verify that an authenticated principal exists before executing protected routes.
 */
export function requireAuth(principal, message = 'Sign in to continue.') {
  if (!principal || !principal.userId) {
    throw new ApiError(401, message, 'UNAUTHENTICATED');
  }
  return principal;
}
