import { Router } from "express";
import bcrypt from "bcryptjs";
import rateLimit from "express-rate-limit";
import {
  changePasswordSchema,
  loginAdminSchema,
  loginMemberSchema,
  registerAdminSchema,
} from "@dineout/shared";
import { prisma } from "../db/prisma.js";
import { randomId } from "../lib/crypto.js";
import { conflict, notFound, unauthorized } from "../lib/errors.js";
import {
  REFRESH_COOKIE,
  clearAuthCookies,
  setAuthCookies,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from "../lib/tokens.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { code: "RATE_LIMITED", message: "Too many attempts. Try again later." } },
});

export function publicUser(user: {
  id: string;
  accountType: "admin" | "member";
  email: string | null;
  displayName: string;
}) {
  return {
    id: user.id,
    accountType: user.accountType,
    email: user.accountType === "admin" ? user.email : null,
    displayName: user.displayName,
  };
}

interface SessionTarget {
  groupId?: string | null;
  role?: "admin" | "mod" | "member" | null;
}

async function issueSession(
  res: import("express").Response,
  user: { id: string; accountType: "admin" | "member" },
  session: SessionTarget = {},
) {
  const groupId = session.groupId ?? null;
  const accessToken = signAccessToken({
    sub: user.id,
    accountType: user.accountType,
    groupId,
    role: session.role ?? null,
  });
  const refresh = signRefreshToken(user.id);
  await prisma.refreshToken.create({
    data: {
      id: refresh.jti,
      userId: user.id,
      groupId,
      expiresAt: refresh.expiresAt,
    },
  });
  setAuthCookies(res, accessToken, refresh.token);
}

router.post("/admin/register", loginLimiter, async (req, res, next) => {
  try {
    const input = registerAdminSchema.parse(req.body);
    const existing = await prisma.user.findUnique({ where: { email: input.email } });
    if (existing) throw conflict("Email is already registered");

    const user = await prisma.user.create({
      data: {
        id: randomId(),
        accountType: "admin",
        email: input.email,
        passwordHash: await bcrypt.hash(input.password, 12),
        displayName: input.displayName,
      },
    });

    await issueSession(res, user);
    res.status(201).json({ user: publicUser(user) });
  } catch (err) {
    next(err);
  }
});

router.post("/admin/login", loginLimiter, async (req, res, next) => {
  try {
    const input = loginAdminSchema.parse(req.body);
    const user = await prisma.user.findUnique({ where: { email: input.email } });
    if (!user || user.accountType !== "admin") {
      throw unauthorized("Incorrect email or password");
    }
    const ok = await bcrypt.compare(input.password, user.passwordHash);
    if (!ok) throw unauthorized("Incorrect email or password");

    await issueSession(res, user);
    res.json({ user: publicUser(user) });
  } catch (err) {
    next(err);
  }
});

router.post("/member/login", loginLimiter, async (req, res, next) => {
  try {
    const input = loginMemberSchema.parse(req.body);
    const memberships = await prisma.groupMember.findMany({
      where: { username: input.username },
      include: { user: true },
      orderBy: { joinedAt: "desc" },
    });

    const seenUsers = new Set<string>();
    let matched: (typeof memberships)[number] | null = null;
    for (const membership of memberships) {
      if (seenUsers.has(membership.userId)) continue;
      seenUsers.add(membership.userId);
      if (await bcrypt.compare(input.password, membership.user.passwordHash)) {
        matched = membership;
        break;
      }
    }

    if (!matched) {
      throw unauthorized("Incorrect username or password");
    }

    await issueSession(res, matched.user, {
      groupId: matched.groupId,
      role: matched.role,
    });
    res.json({ user: publicUser(matched.user) });
  } catch (err) {
    next(err);
  }
});

router.post("/refresh", async (req, res, next) => {
  try {
    const token = req.cookies?.[REFRESH_COOKIE];
    if (!token) throw unauthorized("Session not found");
    const claims = verifyRefreshToken(token);
    if (!claims) throw unauthorized("Invalid session");

    const stored = await prisma.refreshToken.findUnique({ where: { id: claims.jti } });
    if (!stored || stored.revokedAt || stored.expiresAt < new Date()) {
      throw unauthorized("Session has ended");
    }

    const user = await prisma.user.findUnique({ where: { id: stored.userId } });
    if (!user) throw unauthorized("Account not found");

    const role = stored.groupId
      ? (await prisma.groupMember.findUnique({
          where: { groupId_userId: { groupId: stored.groupId, userId: user.id } },
          select: { role: true },
        }))?.role ?? null
      : null;

    await prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date() },
    });
    await issueSession(res, user, { groupId: stored.groupId, role });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

router.post("/logout", async (req, res, next) => {
  try {
    const token = req.cookies?.[REFRESH_COOKIE];
    if (token) {
      const claims = verifyRefreshToken(token);
      if (claims) {
        await prisma.refreshToken
          .update({ where: { id: claims.jti }, data: { revokedAt: new Date() } })
          .catch(() => undefined);
      }
    }
    clearAuthCookies(res);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

router.get("/me", requireAuth, async (req, res, next) => {
  try {
    const user = req.currentUser!;
    let group: { id: string; name: string; role: string } | null = null;
    if (req.auth?.groupId) {
      const membership = await prisma.groupMember.findUnique({
        where: { groupId_userId: { groupId: req.auth.groupId, userId: user.id } },
        include: { group: { select: { id: true, name: true } } },
      });
      if (membership) {
        group = { id: membership.group.id, name: membership.group.name, role: membership.role };
      }
    }
    res.json({
      user: publicUser(user),
      group,
    });
  } catch (err) {
    next(err);
  }
});

router.patch("/password", requireAuth, async (req, res, next) => {
  try {
    const input = changePasswordSchema.parse(req.body);
    const user = req.currentUser!;
    const ok = await bcrypt.compare(input.currentPassword, user.passwordHash);
    if (!ok) throw unauthorized("Current password is incorrect");

    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: await bcrypt.hash(input.newPassword, 12) },
    });
    await prisma.refreshToken.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

export { router as authRouter };
