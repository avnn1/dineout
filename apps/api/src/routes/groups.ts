import { Router } from "express";
import bcrypt from "bcryptjs";
import {
  bulkMembersSchema,
  createGroupSchema,
  memberRoleSchema,
  memberStatusSchema,
  resetMemberPasswordSchema,
  uuidSchema,
  type BulkMemberRow,
} from "@dineout/shared";
import { prisma } from "../db/prisma.js";
import { randomId } from "../lib/crypto.js";
import { badRequest, conflict, notFound } from "../lib/errors.js";
import {
  requireAdminAccount,
  requireAuth,
  requireGroupMember,
  requireGroupRole,
} from "../middleware/auth.js";

const router = Router();

router.get("/public", async (_req, res, next) => {
  try {
    const groups = await prisma.group.findMany({
      select: { id: true, name: true },
      orderBy: { name: "asc" },
      take: 200,
    });
    res.json({ groups });
  } catch (err) {
    next(err);
  }
});

router.use(requireAuth);

router.get("/", async (req, res, next) => {
  try {
    const userId = req.currentUser!.id;
    const memberships = await prisma.groupMember.findMany({
      where: { userId },
      include: {
        group: {
          include: { _count: { select: { members: true } } },
        },
      },
      orderBy: { joinedAt: "asc" },
    });

    const ids = memberships.map((m) => m.groupId);
    const activeCounts = ids.length
      ? await prisma.vote.groupBy({
          by: ["groupId"],
          where: {
            groupId: { in: ids },
            OR: [
              { voteDeadline: { gt: new Date() } },
              { orderDeadline: { gt: new Date() } },
              { orderDeadline: null },
            ],
          },
          _count: { _all: true },
        })
      : [];
    const activeMap = new Map(activeCounts.map((c) => [c.groupId, c._count._all]));

    res.json({
      groups: memberships.map((m) => ({
        id: m.group.id,
        name: m.group.name,
        adminId: m.group.adminId,
        createdAt: m.group.createdAt.toISOString(),
        role: m.role,
        isDisabled: m.isDisabled,
        memberCount: m.group._count.members,
        activeVoteCount: activeMap.get(m.groupId) ?? 0,
      })),
    });
  } catch (err) {
    next(err);
  }
});

function pickInheritedMembers(
  rows: Array<{ userId: string; role: "admin" | "mod" | "member"; username: string | null }>,
  adminId: string,
) {
  const seenUsers = new Set<string>([adminId]);
  const seenUsernames = new Set<string>();
  const result: Array<{ userId: string; role: "mod" | "member"; username: string | null }> = [];

  for (const row of rows) {
    if (seenUsers.has(row.userId)) continue;
    const usernameKey = row.username?.toLowerCase();
    if (usernameKey && seenUsernames.has(usernameKey)) continue;

    seenUsers.add(row.userId);
    if (usernameKey) seenUsernames.add(usernameKey);
    result.push({
      userId: row.userId,
      role: row.role === "mod" ? "mod" : "member",
      username: row.username,
    });
  }

  return result;
}

router.post("/", requireAdminAccount, async (req, res, next) => {
  try {
    const input = createGroupSchema.parse(req.body);
    const admin = req.currentUser!;

    const existingMembers = await prisma.groupMember.findMany({
      where: {
        group: { adminId: admin.id },
        userId: { not: admin.id },
      },
      select: { userId: true, role: true, username: true },
      orderBy: { joinedAt: "desc" },
    });

    const inherited = pickInheritedMembers(existingMembers, admin.id);

    const group = await prisma.group.create({
      data: {
        id: randomId(),
        name: input.name,
        adminId: admin.id,
        members: {
          create: [{ userId: admin.id, role: "admin" }, ...inherited],
        },
      },
    });

    res.status(201).json({
      group: {
        id: group.id,
        name: group.name,
        adminId: group.adminId,
        createdAt: group.createdAt.toISOString(),
        role: "admin",
        isDisabled: false,
        memberCount: 1 + inherited.length,
        activeVoteCount: 0,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get("/:groupId", requireGroupMember(), async (req, res, next) => {
  try {
    const group = await prisma.group.findUnique({
      where: { id: req.params.groupId },
      include: { _count: { select: { members: true, votes: true } } },
    });
    if (!group) throw notFound("Group not found");
    res.json({
      group: {
        id: group.id,
        name: group.name,
        adminId: group.adminId,
        createdAt: group.createdAt.toISOString(),
        timezone: group.timezone,
        role: req.membership!.role,
        isDisabled: req.membership!.isDisabled,
        memberCount: group._count.members,
        voteCount: group._count.votes,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get("/:groupId/members", requireGroupMember(), async (req, res, next) => {
  try {
    const isAdmin = req.membership!.role === "admin";
    const members = await prisma.groupMember.findMany({
      where: { groupId: req.params.groupId },
      include: {
        user: {
          select: { id: true, displayName: true, email: true, accountType: true },
        },
      },
    });

    const order = { admin: 0, mod: 1, member: 2 } as const;
    members.sort((a, b) => {
      const roleDiff = order[a.role] - order[b.role];
      if (roleDiff !== 0) return roleDiff;
      return a.user.displayName.localeCompare(b.user.displayName);
    });

    res.json({
      members: members.map((m) => ({
        userId: m.userId,
        displayName: m.user.displayName,
        username: m.username,
        email: isAdmin ? m.user.email : null,
        accountType: m.user.accountType,
        role: m.role,
        isDisabled: m.isDisabled,
        joinedAt: m.joinedAt.toISOString(),
      })),
    });
  } catch (err) {
    next(err);
  }
});

async function createBulkMembersForGroups(groupIds: string[], members: BulkMemberRow[]) {
  const usernames = members.map((m) => m.username);
  if (new Set(usernames).size !== usernames.length) {
    throw badRequest("Daftar mengandung username yang sama");
  }

  const existing = await prisma.groupMember.findMany({
    where: { groupId: { in: groupIds }, username: { in: usernames } },
    select: { username: true },
  });
  if (existing.length > 0) {
    const taken = [...new Set(existing.map((e) => e.username).filter(Boolean))];
    throw conflict(`Username sudah dipakai: ${taken.join(", ")}`);
  }

  const hashes = await Promise.all(members.map((m) => bcrypt.hash(m.password, 12)));

  const created = await prisma.$transaction(
    members.map((m, i) =>
      prisma.user.create({
        data: {
          id: randomId(),
          accountType: "member",
          passwordHash: hashes[i],
          displayName: m.displayName,
          mustPromptPasswordChange: true,
          memberships: {
            create: groupIds.map((groupId) => ({
              groupId,
              role: "member",
              username: m.username,
            })),
          },
        },
        select: { id: true, displayName: true },
      }),
    ),
  );

  return created.map((c, i) => ({
    userId: c.id,
    displayName: c.displayName,
    username: members[i].username,
  }));
}

router.post("/members/bulk", requireAdminAccount, async (req, res, next) => {
  try {
    const input = bulkMembersSchema.parse(req.body);
    const ownedGroups = await prisma.group.findMany({
      where: { adminId: req.currentUser!.id },
      select: { id: true },
    });
    if (ownedGroups.length === 0) {
      throw badRequest("Buat minimal 1 dineout dulu sebelum tambah user");
    }

    const created = await createBulkMembersForGroups(
      ownedGroups.map((g) => g.id),
      input.members,
    );
    res.status(201).json({ created });
  } catch (err) {
    next(err);
  }
});

router.post(
  "/:groupId/members/bulk",
  requireGroupMember(),
  requireGroupRole("admin"),
  async (req, res, next) => {
    try {
      const input = bulkMembersSchema.parse(req.body);
      const created = await createBulkMembersForGroups([req.params.groupId], input.members);
      res.status(201).json({ created });
    } catch (err) {
      next(err);
    }
  },
);

router.patch(
  "/:groupId/members/:userId/role",
  requireGroupMember(),
  requireGroupRole("admin"),
  async (req, res, next) => {
    try {
      const userId = uuidSchema.parse(req.params.userId);
      const input = memberRoleSchema.parse(req.body);
      const member = await prisma.groupMember.findUnique({
        where: { groupId_userId: { groupId: req.params.groupId, userId } },
      });
      if (!member) throw notFound("Member not found");
      if (member.role === "admin") throw badRequest("The admin role can’t be changed");

      const updated = await prisma.groupMember.update({
        where: { groupId_userId: { groupId: req.params.groupId, userId } },
        data: { role: input.role },
      });
      res.json({ member: { userId, role: updated.role } });
    } catch (err) {
      next(err);
    }
  },
);

router.patch(
  "/:groupId/members/:userId/status",
  requireGroupMember(),
  requireGroupRole("admin"),
  async (req, res, next) => {
    try {
      const userId = uuidSchema.parse(req.params.userId);
      const groupId = req.params.groupId;
      const input = memberStatusSchema.parse(req.body);

      const member = await prisma.groupMember.findUnique({
        where: { groupId_userId: { groupId, userId } },
      });
      if (!member) throw notFound("Member not found");
      if (member.role === "admin") throw badRequest("Admin tidak bisa dinonaktifkan");

      const updated = await prisma.$transaction(async (tx) => {
        const nextMember = await tx.groupMember.update({
          where: { groupId_userId: { groupId, userId } },
          data: { isDisabled: input.isDisabled },
        });
        if (input.isDisabled) {
          await tx.voteBallot.deleteMany({
            where: { userId, vote: { groupId, voteDeadline: { gt: new Date() } } },
          });
        }
        return nextMember;
      });

      res.json({ member: { userId, isDisabled: updated.isDisabled } });
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  "/:groupId/members/:userId/password",
  requireGroupMember(),
  requireGroupRole("admin"),
  async (req, res, next) => {
    try {
      const userId = uuidSchema.parse(req.params.userId);
      const input = resetMemberPasswordSchema.parse(req.body);
      const member = await prisma.groupMember.findUnique({
        where: { groupId_userId: { groupId: req.params.groupId, userId } },
        include: { user: { select: { accountType: true } } },
      });
      if (!member) throw notFound("Member not found");
      if (member.user.accountType !== "member") {
        throw badRequest("An admin password can only be changed by its owner in Profile");
      }

      await prisma.user.update({
        where: { id: userId },
        data: {
          passwordHash: await bcrypt.hash(input.newPassword, 12),
          mustPromptPasswordChange: true,
        },
      });
      await prisma.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  },
);

router.delete(
  "/:groupId/members/:userId",
  requireGroupMember(),
  requireGroupRole("admin"),
  async (req, res, next) => {
    try {
      const userId = uuidSchema.parse(req.params.userId);
      const groupId = req.params.groupId;
      const scopeAll = req.query.scope === "all";

      const member = await prisma.groupMember.findUnique({
        where: { groupId_userId: { groupId, userId } },
      });
      if (!member) throw notFound("Member not found");
      if (member.role === "admin") throw badRequest("The admin can’t be removed");

      await prisma.$transaction(async (tx) => {
        await tx.voteBallot.deleteMany({
          where: { userId, vote: { groupId } },
        });

        if (scopeAll) {
          await tx.groupMember.deleteMany({
            where: {
              userId,
              role: { not: "admin" },
              group: { adminId: req.currentUser!.id },
            },
          });
        } else {
          await tx.groupMember.delete({
            where: { groupId_userId: { groupId, userId } },
          });
        }

        const remaining = await tx.groupMember.count({ where: { userId } });
        if (remaining === 0) {
          await tx.refreshToken.updateMany({
            where: { userId, revokedAt: null },
            data: { revokedAt: new Date() },
          });
        }
      });

      res.status(204).end();
    } catch (err) {
      next(err);
    }
  },
);

export { router as groupsRouter };
