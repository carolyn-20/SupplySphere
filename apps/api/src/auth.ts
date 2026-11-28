import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";

const secret = process.env.JWT_SECRET || "local-development-secret-change-me";
export type AuthUser = { id: string; email: string; role: string };
declare global { namespace Express { interface Request { user?: AuthUser } } }

export function signToken(user: AuthUser) {
  return jwt.sign(user, secret, { expiresIn: "8h" });
}
export async function hashPassword(password: string) {
  return bcrypt.hash(password, 12);
}
export async function verifyPassword(password: string, hash: string) {
  return bcrypt.compare(password, hash);
}
export function authenticate(req: Request, res: Response, next: NextFunction) {
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, "");
  if (!token) return res.status(401).json({ error: "Authentication required" });
  try {
    req.user = jwt.verify(token, secret) as AuthUser;
    next();
  } catch {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
}
export function allowRoles(...roles: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user || (req.user.role !== "ADMIN" && !roles.includes(req.user.role)))
      return res.status(403).json({ error: "You do not have permission to perform this action" });
    next();
  };
}
