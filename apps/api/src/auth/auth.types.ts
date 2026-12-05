export type Role = 'admin' | 'seller' | 'buyer';

/** The user as api sees it: a trimmed copy of Payload's /api/users/me. */
export interface AuthUser {
  id: number;
  email: string;
  name: string | null;
  role: Role;
}

/** Claims of a verified Payload JWT that api relies on. */
export interface VerifiedToken {
  userId: number;
  /** Payload session id; logging out deletes it. */
  sid: string;
  /** Expiry, unix seconds. */
  exp: number;
}
