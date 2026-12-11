import type { RequestHandler } from "express";
import type { Role } from "../lib/tokens.js";

export function authenticate(secret: string): RequestHandler {
  void secret;
  return () => {
    throw new Error("not implemented");
  };
}

export function requireRole(...roles: Role[]): RequestHandler {
  void roles;
  return () => {
    throw new Error("not implemented");
  };
}
