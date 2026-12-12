import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { authApi } from "../api/gateway";
import type { AuthResponse, PublicUser } from "../api/types";
import { clearSession, readSession, writeSession, type Session } from "./session";

type AuthContextValue = {
  session: Session | null;
  signIn(result: AuthResponse): void;
  signOut(): void;
  /**
   * D10: the promotion returns a fresh token, and storing it is the whole point —
   * the old token still says USER, so a UI-only role change would 403 on create.
   */
  becomeOrganizer(): Promise<PublicUser>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(() => readSession());

  const signIn = useCallback((result: AuthResponse) => {
    writeSession(result);
    setSession(result);
  }, []);

  const signOut = useCallback(() => {
    clearSession();
    setSession(null);
  }, []);

  const becomeOrganizer = useCallback(async (): Promise<PublicUser> => {
    const result = await authApi.becomeOrganizer();
    writeSession(result);
    setSession(result);
    return result.user;
  }, []);

  const value = useMemo(
    () => ({ session, signIn, signOut, becomeOrganizer }),
    [session, signIn, signOut, becomeOrganizer],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (value === null) {
    throw new Error("useAuth must be used inside <AuthProvider>.");
  }

  return value;
}
