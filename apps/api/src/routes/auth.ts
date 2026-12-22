import { Router } from "express";
import bcrypt from "bcryptjs";
import rateLimit from "express-rate-limit";
import {
  changePasswordSchema,
  loginSchema,
} from "@dineout/shared";
import { prisma } from "../db/prisma.js";
import { unauthorized } from "../lib/errors.js";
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
  mustPromptPasswordChange?: boolean;
}) {
  return {
    id: user.id,
    accountType: user.accountType,
    email: user.accountType === "admin" ? user.email : null,
    displayName: user.displayName,
    mustPromptPasswordChange: Boolean(user.mustPromptPasswordChange),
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
  rememberMe = true,
) {
  const groupId = session.groupId ?? null;
  const accessToken = signAccessToken(
    {
      sub: user.id,
      accountType: user.accountType,
      groupId,
      role: session.role ?? null,
    },
    rememberMe,
  );
  const refresh = signRefreshToken(user.id, rememberMe);
  await prisma.refreshToken.create({
    data: {
      id: refresh.jti,
      userId: user.id,
      groupId,
      expiresAt: refresh.expiresAt,
    },
  });
  setAuthCookies(res, accessToken, refresh.token, rememberMe);
}

async function authenticateAdminByEmail(email: string, password: string) {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || user.accountType !== "admin") return null;
  const ok = await bcrypt.compare(password, user.passwordHash);
  return ok ? { user, session: {} as SessionTarget } : null;
}

async function authenticateMemberByUsername(username: string, password: string) {
  const memberships = await prisma.groupMember.findMany({
    where: { username },
    include: { user: true },
    orderBy: { joinedAt: "desc" },
  });

  const seenUsers = new Set<string>();
  for (const membership of memberships) {
    if (seenUsers.has(membership.userId)) continue;
    seenUsers.add(membership.userId);
    if (membership.user.accountType !== "member") continue;
    if (await bcrypt.compare(password, membership.user.passwordHash)) {
      return {
        user: membership.user,
        session: { groupId: membership.groupId, role: membership.role } satisfies SessionTarget,
      };
    }
  }
  return null;
}

router.post("/login", loginLimiter, async (req, res, next) => {
  try {
    const input = loginSchema.parse(req.body);
    const result = input.identifier.includes("@")
      ? await authenticateAdminByEmail(input.identifier, input.password)
      : await authenticateMemberByUsername(input.identifier, input.password);

    if (!result) {
      throw unauthorized("Email/username atau password salah");
    }

    await issueSession(res, result.user, result.session, input.rememberMe);
    res.json({ user: publicUser(result.user) });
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

    const rememberMe =
      stored.expiresAt.getTime() - stored.createdAt.getTime() > 45 * 24 * 60 * 60 * 1000;

    await prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date() },
    });
    await issueSession(res, user, { groupId: stored.groupId, role }, rememberMe);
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
    if (!ok) throw unauthorized("Password sekarang salah");

    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash: await bcrypt.hash(input.newPassword, 12),
        mustPromptPasswordChange: false,
      },
    });
    await prisma.refreshToken.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await issueSession(res, user, {
      groupId: req.auth?.groupId ?? null,
      role: req.auth?.role ?? null,
    });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

router.post("/password-prompt/dismiss", requireAuth, async (req, res, next) => {
  try {
    await prisma.user.update({
      where: { id: req.currentUser!.id },
      data: { mustPromptPasswordChange: false },
    });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

export { router as authRouter };
