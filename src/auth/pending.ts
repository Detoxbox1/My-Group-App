/**
 * Holds the sign-up payload between the sign-up screen and the verify screen.
 * Kept in memory (never in URL params) so the password never touches routes/logs.
 */
export interface PendingSignup {
  email: string;
  fullName: string;
  username: string;
  password: string;
}

let pending: PendingSignup | null = null;

export function setPendingSignup(p: PendingSignup): void {
  pending = p;
}

export function getPendingSignup(): PendingSignup | null {
  return pending;
}

export function clearPendingSignup(): void {
  pending = null;
}
