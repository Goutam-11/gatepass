import type { Role } from "./tokens.js";

/**
 * The caller, as a domain service may know them: the id and role that came out
 * of a verified token. Modules that share this type cannot accidentally accept
 * an identity built from a request body.
 */
export type Actor = { id: string; role: Role };
