/**
 * Backoff configuration for automatic reconnection.
 *
 * The delay before attempt `n` (zero-based) is
 * `min(initialDelaySeconds * backoffMultiplier^n, maxDelaySeconds)`.
 */
export interface ReconnectOptions {
  /** Maximum attempts before giving up (ignored when `forever` is true). */
  maxAttempts: number;

  /** Delay before the first retry, in seconds. */
  initialDelaySeconds: number;

  /** Upper bound on the delay between attempts, in seconds. */
  maxDelaySeconds: number;

  /** Factor applied to the delay after each attempt. */
  backoffMultiplier: number;

  /** Retry indefinitely instead of stopping after `maxAttempts`. */
  forever: boolean;
}

/** Default reconnect options, matching the Unity and Android clients. */
export const DEFAULT_RECONNECT_OPTIONS: ReconnectOptions = {
  maxAttempts: 5,
  initialDelaySeconds: 0.5,
  maxDelaySeconds: 10,
  backoffMultiplier: 2,
  forever: false,
};