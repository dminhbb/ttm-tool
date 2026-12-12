/**
 * "Shout box" (REQ-20261211-01) — an error with an HTTP status, so /api/shout-box routes can throw it and let
 * shout-box/http.ts turn it into the right status. Mirrors GameError / NewsLetterError.
 */
export class ShoutBoxError extends Error {
  readonly status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = 'ShoutBoxError';
    this.status = status;
  }
}
