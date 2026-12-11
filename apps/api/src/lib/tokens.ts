export type Role = "USER" | "ORGANIZER" | "ADMIN";

export type TokenUser = {
  id: string;
  role: Role;
  email: string;
};

export type AccessTokenClaims = {
  sub: string;
  role: Role;
  email: string;
};

export async function signAccessToken(user: TokenUser, secret: string): Promise<string> {
  void user;
  void secret;
  throw new Error("not implemented");
}

export async function verifyAccessToken(
  token: string,
  secret: string,
): Promise<AccessTokenClaims> {
  void token;
  void secret;
  throw new Error("not implemented");
}
