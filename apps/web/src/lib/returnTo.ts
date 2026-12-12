/** Only a same-origin path is a safe post-login destination (no open redirect). */
export function safeReturnTo(value: string | null): string {
  if (value === null || !value.startsWith("/") || value.startsWith("//")) {
    return "/";
  }

  return value;
}
