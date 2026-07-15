import { NextFunction, Request, Response } from "express";
import { auth } from "../config/firebase";
import { AppError } from "../utils/AppError";

export interface AuthenticatedRequest extends Request {
  admin?: {
    uid: string;
    email?: string;
  };
}

/**
 * Verifies the Firebase ID token sent in the Authorization header.
 * Only authenticated admins may reach protected routes - students never log in.
 */
export const requireAdminAuth = async (
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const header = req.headers.authorization;
    if (!header || !header.startsWith("Bearer ")) {
      throw new AppError("Missing or invalid Authorization header", 401);
    }

    const token = header.split(" ")[1];
    const decoded = await auth.verifyIdToken(token);

    req.admin = { uid: decoded.uid, email: decoded.email };
    next();
  } catch (err) {
    if (err instanceof AppError) return next(err);
    next(new AppError("Unauthorized: invalid or expired token", 401));
  }
};
