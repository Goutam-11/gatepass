export async function hashPassword(plain: string): Promise<string> {
  void plain;
  throw new Error("not implemented");
}

export async function verifyPassword(plain: string, stored: string): Promise<boolean> {
  void plain;
  void stored;
  throw new Error("not implemented");
}
