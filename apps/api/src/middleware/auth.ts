import type { NextFunction, Request, Response } from "express";
import type { GroupRole } from "@prisma/client";
import { prisma } from "../db/prisma.js";
import { forbidden, notFound, unauthorized } from "../lib/errors.js";
import { ACCESS_COOKIE, clearAuthCookies, verifyAccessToken } from "../lib/tokens.js";

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  try {
    const token = req.cookies?.[ACCESS_COOKIE];
    if (!token) return next(unauthorized());

    const claims = verifyAccessToken(token);
    if (!claims) {
      return res
        .status(401)
        .json({ error: { code: "TOKEN_EXPIRED", message: "Sesi kedaluwarsa" } });
    }

    const user = await prisma.user.findUnique({ where: { id: claims.sub } });
    if (!user) {
      clearAuthCookies(res);
      return next(unauthorized("Account not found"));
    }

    req.auth = claims;
    req.currentUser = user;
    next();
  } catch (err) {
    next(err);
  }
}

export function requireAdminAccount(req: Request, _res: Response, next: NextFunction) {
  if (!req.currentUser) return next(unauthorized());
  if (req.currentUser.accountType !== "admin") {
    return next(forbidden("Only admins can do this"));
  }
  next();
}

export function requireGroupMember(paramName = "groupId") {
  return async (req: Request, _res: Response, next: NextFunction) => {
    try {
      const user = req.currentUser;
      if (!user) throw unauthorized();
      const groupId = req.params[paramName];
      if (!groupId) throw notFound("Group not found");

      const membership = await prisma.groupMember.findUnique({
        where: { groupId_userId: { groupId, userId: user.id } },
        select: { groupId: true, role: true, isDisabled: true },
      });
      if (!membership) throw forbidden("You aren’t a member of this group");

      req.membership = membership;
      next();
    } catch (err) {
      next(err);
    }
  };
}

export function requireActiveMember(req: Request, _res: Response, next: NextFunction) {
  if (!req.membership) return next(forbidden("You aren’t a member of this group"));
  if (req.membership.isDisabled) {
    return next(forbidden("Akun kamu sedang dinonaktifkan sementara untuk dineout ini"));
  }
  next();
}

export function requireGroupRole(...roles: GroupRole[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.membership) return next(forbidden("You aren’t a member of this group"));
    if (!roles.includes(req.membership.role)) {
      return next(forbidden("Your role can’t do this"));
    }
    next();
  };
}
