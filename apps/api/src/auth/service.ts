import type { AuthService, AuthServiceDeps } from "./types.js";

export function createAuthService(deps: AuthServiceDeps): AuthService {
  void deps;
  throw new Error("not implemented");
}
