import { Router } from "express";
import {
  LIMITS,
  castBallotSchema,
  createVoteSchema,
  extendOrderDeadlineSchema,
  resolveVoteWinner,
  startRunoffSchema,
  submitOrderSchema,
  tallyVotes,
  updateVoteSchema,
  uploadVoteMenuSchema,
  voteStatusAt,
} from "@dineout/shared";
import { prisma } from "../db/prisma.js";
import { randomId } from "../lib/crypto.js";
import { badRequest, forbidden, notFound } from "../lib/errors.js";
import {
  collectUploadedFiles,
  deleteMenuFiles,
  saveMenuFile,
  uploadMenuFiles,
  type StoredMenuFile,
} from "../lib/upload.js";
import {
  requireActiveMember,
  requireAuth,
  requireGroupMember,
  requireGroupRole,
} from "../middleware/auth.js";
import { getVoteAccess, serializeVote, voteBallotsInclude } from "../services/access.js";

const router = Router();
router.use(requireAuth);

function parseDeadline(value: string, label: string): Date {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw badRequest(`Invalid ${label}`);
  return date;
}

const voteDetailInclude = {
  options: true,
  menuFiles: { orderBy: { sortOrder: "asc" as const } },
  ballots: voteBallotsInclude,
} as const;

async function loadVoteDetail(voteId: string) {
  return prisma.vote.findUniqueOrThrow({
    where: { id: voteId },
    include: voteDetailInclude,
  });
}

async function hasVoteMenu(vote: { id: string; menuText: string | null; menuImagePath: string | null }) {
  if (vote.menuText || vote.menuImagePath) return true;
  const count = await prisma.voteMenuFile.count({ where: { voteId: vote.id } });
  return count > 0;
}

router.get("/groups/:groupId/votes", requireGroupMember(), async (req, res, next) => {
  try {
    const userId = req.currentUser!.id;
    const votes = await prisma.vote.findMany({
      where: { groupId: req.params.groupId },
      orderBy: { createdAt: "desc" },
      include: {
        _count: { select: { orders: true } },
        orders: { where: { userId }, select: { id: true } },
        ...voteDetailInclude,
      },
    });

    res.json({
      votes: votes.map((v) =>
        serializeVote(v, {
          userId,
          orderCount: v._count.orders,
          hasMyOrder: v.orders.length > 0,
        }),
      ),
    });
  } catch (err) {
    next(err);
  }
});

router.post(
  "/groups/:groupId/votes",
  requireGroupMember(),
  requireGroupRole("admin", "mod"),
  requireActiveMember,
  async (req, res, next) => {
    try {
      const user = req.currentUser!;
      const input = createVoteSchema.parse(req.body);
      const voteDeadline = parseDeadline(input.voteDeadline, "voting deadline");
      if (voteDeadline <= new Date()) {
        throw badRequest("The voting deadline must be in the future");
      }

      const vote = await prisma.$transaction(async (tx) => {
        const voteId = randomId();
        await tx.vote.create({
          data: {
            id: voteId,
            groupId: req.params.groupId,
            storeName: "Place vote",
            mapsUrl: "https://maps.google.com",
            voteDeadline,
            createdBy: user.id,
          },
        });
        await tx.voteOption.createMany({
          data: input.options.map((option, index) => ({
            id: randomId(),
            voteId,
            name: option.name,
            mapsUrl: option.mapsUrl,
            sortOrder: index,
          })),
        });
        return tx.vote.findUniqueOrThrow({
          where: { id: voteId },
          include: {
            options: true,
            ballots: voteBallotsInclude,
          },
        });
      });

      res.status(201).json({ vote: serializeVote(vote, { userId: user.id }) });
    } catch (err) {
      next(err);
    }
  },
);

router.get("/votes/:id", async (req, res, next) => {
  try {
    const userId = req.currentUser!.id;
    const { vote, role, isDisabled } = await getVoteAccess(userId, req.params.id);
    const [detail, orderCount, mine] = await Promise.all([
      loadVoteDetail(vote.id),
      prisma.voteOrder.count({ where: { voteId: vote.id } }),
      prisma.voteOrder.findUnique({
        where: { voteId_userId: { voteId: vote.id, userId } },
        select: { id: true },
      }),
    ]);
    res.json({
      vote: serializeVote(detail, {
        userId,
        orderCount,
        hasMyOrder: Boolean(mine),
      }),
      role,
      isDisabled,
    });
  } catch (err) {
    next(err);
  }
});

router.patch("/votes/:id", async (req, res, next) => {
  try {
    const user = req.currentUser!;
    const { vote, role, isDisabled } = await getVoteAccess(user.id, req.params.id);
    if (isDisabled) throw forbidden("Akun kamu sedang dinonaktifkan sementara untuk dineout ini");
    if (role !== "admin" && role !== "mod") {
      throw forbidden("Your role can’t do this");
    }
    if (new Date() >= vote.voteDeadline) {
      throw badRequest("The voting deadline has passed, so the vote can’t be edited");
    }

    const input = updateVoteSchema.parse(req.body);
    const voteDeadline = input.voteDeadline
      ? parseDeadline(input.voteDeadline, "voting deadline")
      : vote.voteDeadline;
    if (input.voteDeadline && voteDeadline <= new Date()) {
      throw badRequest("The new voting deadline must be in the future");
    }

    if (input.options) {
      if (vote.round > 1) {
        throw badRequest("The place list is locked during a runoff");
      }
      const ballotCount = await prisma.voteBallot.count({ where: { voteId: vote.id } });
      if (ballotCount > 0) {
        throw badRequest("Places can’t change once members have started voting");
      }
    }

    await prisma.$transaction(async (tx) => {
      if (input.options) {
        await tx.voteOption.deleteMany({ where: { voteId: vote.id } });
        await tx.voteOption.createMany({
          data: input.options!.map((option, index) => ({
            id: randomId(),
            voteId: vote.id,
            name: option.name,
            mapsUrl: option.mapsUrl,
            sortOrder: index,
          })),
        });
      }
      await tx.vote.update({
        where: { id: vote.id },
        data: { voteDeadline, updatedBy: user.id },
      });
    });

    const updated = await loadVoteDetail(vote.id);
    res.json({ vote: serializeVote(updated, { userId: user.id }) });
  } catch (err) {
    next(err);
  }
});

router.put("/votes/:id/ballot", async (req, res, next) => {
  try {
    const userId = req.currentUser!.id;
    const { vote, isDisabled } = await getVoteAccess(userId, req.params.id);
    if (isDisabled) {
      throw forbidden("Akun kamu sedang dinonaktifkan sementara untuk dineout ini");
    }
    if (new Date() >= vote.voteDeadline) {
      throw badRequest("The voting deadline has passed, so picks can’t change");
    }

    const input = castBallotSchema.parse(req.body);
    const option = await prisma.voteOption.findFirst({
      where: { id: input.optionId, voteId: vote.id, eliminatedRound: null },
      select: { id: true },
    });
    if (!option) throw badRequest("That place isn’t in this voting round");

    await prisma.voteBallot.upsert({
      where: { voteId_userId: { voteId: vote.id, userId } },
      create: { id: randomId(), voteId: vote.id, optionId: option.id, userId },
      update: { optionId: option.id },
    });

    const updated = await loadVoteDetail(vote.id);
    res.json({ vote: serializeVote(updated, { userId }) });
  } catch (err) {
    next(err);
  }
});

router.delete("/votes/:id/ballot", async (req, res, next) => {
  try {
    const userId = req.currentUser!.id;
    const { vote, isDisabled } = await getVoteAccess(userId, req.params.id);
    if (isDisabled) {
      throw forbidden("Akun kamu sedang dinonaktifkan sementara untuk dineout ini");
    }
    if (new Date() >= vote.voteDeadline) {
      throw badRequest("The voting deadline has passed, so picks can’t change");
    }

    await prisma.voteBallot.deleteMany({ where: { voteId: vote.id, userId } });
    const updated = await loadVoteDetail(vote.id);
    res.json({ vote: serializeVote(updated, { userId }) });
  } catch (err) {
    next(err);
  }
});

router.post("/votes/:id/runoff", async (req, res, next) => {
  try {
    const user = req.currentUser!;
    const { vote, role, isDisabled } = await getVoteAccess(user.id, req.params.id);
    if (isDisabled) throw forbidden("Akun kamu sedang dinonaktifkan sementara untuk dineout ini");
    if (role !== "admin" && role !== "mod") {
      throw forbidden("Your role can’t do this");
    }
    const now = new Date();
    if (now < vote.voteDeadline) {
      throw badRequest("The voting deadline hasn’t passed yet, so a new round can’t start");
    }
    if (await hasVoteMenu(vote)) {
      throw badRequest("The menu is already uploaded, so the vote can’t be re-run");
    }

    const input = startRunoffSchema.parse(req.body);
    const voteDeadline = parseDeadline(input.voteDeadline, "new voting deadline");
    if (voteDeadline <= now) {
      throw badRequest("The new voting deadline must be in the future");
    }

    const detail = await loadVoteDetail(vote.id);
    const active = detail.options.filter((option) => option.eliminatedRound === null);
    if (active.length < 2) {
      throw badRequest("Not enough places remain for a new round");
    }

    const activeIds = active.map((option) => option.id);
    const { max, leaders, counts } = tallyVotes(
      activeIds,
      detail.ballots.map((ballot) => ballot.optionId),
    );
    if (max > 0 && leaders.length === 1) {
      throw badRequest("The vote already has a winner. Upload the menu instead");
    }

    const keep = new Set(leaders.length > 0 ? leaders : activeIds);
    const round = vote.round + 1;

    const updated = await prisma.$transaction(async (tx) => {
      for (const option of active) {
        if (keep.has(option.id)) continue;
        await tx.voteOption.update({
          where: { id: option.id },
          data: {
            eliminatedRound: vote.round,
            eliminatedVoteCount: counts.get(option.id) ?? 0,
          },
        });
      }
      await tx.voteBallot.deleteMany({ where: { voteId: vote.id } });
      return tx.vote.update({
        where: { id: vote.id },
        data: { round, voteDeadline, winnerOptionId: null, updatedBy: user.id },
        include: voteDetailInclude,
      });
    });

    res.json({ vote: serializeVote(updated, { userId: user.id }) });
  } catch (err) {
    next(err);
  }
});

router.put(
  "/votes/:id/menu",
  uploadMenuFiles.fields([
    { name: "menuFiles", maxCount: LIMITS.maxMenuFiles },
    { name: "menuImage", maxCount: 1 },
  ]),
  async (req, res, next) => {
    const savedFiles: StoredMenuFile[] = [];
    try {
      const user = req.currentUser!;
      const { vote, role, isDisabled } = await getVoteAccess(user.id, req.params.id);
      if (isDisabled) throw forbidden("Akun kamu sedang dinonaktifkan sementara untuk dineout ini");
      if (role !== "admin" && role !== "mod") {
        throw forbidden("Your role can’t do this");
      }
      const now = new Date();
      if (now < vote.voteDeadline) {
        throw badRequest("The menu is uploaded after the voting deadline once a winning place is decided");
      }
      const menuUploaded = await hasVoteMenu(vote);
      if (menuUploaded && vote.orderDeadline && now >= vote.orderDeadline) {
        throw badRequest("This vote is already closed");
      }

      const input = uploadVoteMenuSchema.parse(req.body);
      const orderDeadline = parseDeadline(input.orderDeadline, "order deadline");
      if (orderDeadline <= now) {
        throw badRequest("The order deadline must be in the future");
      }

      const detail = await loadVoteDetail(vote.id);
      const optionIds = detail.options
        .filter((option) => option.eliminatedRound === null)
        .map((option) => option.id);
      const winnerOptionId = resolveVoteWinner(
        now,
        detail.voteDeadline,
        optionIds,
        detail.ballots.map((ballot) => ballot.optionId),
        detail.winnerOptionId,
      );
      if (!winnerOptionId) {
        throw badRequest(
          optionIds.length === 0
            ? "This vote has no places yet"
            : "The vote has no winner yet. Start a runoff if the top places are tied",
        );
      }
      const winner = detail.options.find((option) => option.id === winnerOptionId);
      if (!winner) throw badRequest("The winning place isn’t in this vote");

      const menuText = input.menuText?.trim() || null;
      const incomingFiles = collectUploadedFiles(req);
      for (const file of incomingFiles) {
        savedFiles.push(await saveMenuFile("menus", file));
      }

      const replaceExistingFiles = savedFiles.length > 0;
      const oldFilePaths = replaceExistingFiles
        ? [detail.menuImagePath, ...detail.menuFiles.map((f) => f.filePath)]
        : [];
      const menuImagePath = replaceExistingFiles
        ? savedFiles.find((f) => f.fileType === "image")?.path ?? null
        : detail.menuImagePath;

      if (!menuText && !menuImagePath && savedFiles.length === 0 && detail.menuFiles.length === 0) {
        throw badRequest("Isi teks menu atau unggah minimal satu file menu (gambar/PDF)");
      }

      const updated = await prisma.$transaction(async (tx) => {
        if (replaceExistingFiles) {
          await tx.voteMenuFile.deleteMany({ where: { voteId: vote.id } });
          await tx.voteMenuFile.createMany({
            data: savedFiles.map((file, index) => ({
              id: randomId(),
              voteId: vote.id,
              filePath: file.path,
              fileType: file.fileType,
              fileName: file.fileName,
              sortOrder: index,
            })),
          });
        }
        return tx.vote.update({
          where: { id: vote.id },
          data: {
            storeName: winner.name,
            mapsUrl: winner.mapsUrl,
            winnerOptionId: winner.id,
            menuText,
            menuImagePath,
            orderDeadline,
            updatedBy: user.id,
          },
          include: voteDetailInclude,
        });
      });

      if (oldFilePaths.length > 0) await deleteMenuFiles(oldFilePaths);
      res.json({ vote: serializeVote(updated, { userId: user.id }) });
    } catch (err) {
      if (savedFiles.length > 0) await deleteMenuFiles(savedFiles.map((f) => f.path));
      next(err);
    }
  },
);

router.patch("/votes/:id/order-deadline", async (req, res, next) => {
  try {
    const user = req.currentUser!;
    const { vote, role, isDisabled } = await getVoteAccess(user.id, req.params.id);
    if (isDisabled) throw forbidden("Akun kamu sedang dinonaktifkan sementara untuk dineout ini");
    if (role !== "admin") {
      throw forbidden("Only admins can extend the order deadline");
    }

    const menuUploaded = await hasVoteMenu(vote);
    if (!menuUploaded || !vote.orderDeadline) {
      throw badRequest("Upload the menu before extending the order deadline");
    }

    const input = extendOrderDeadlineSchema.parse(req.body);
    const now = new Date();
    const orderDeadline = parseDeadline(input.orderDeadline, "order deadline");
    if (orderDeadline <= now) {
      throw badRequest("The new order deadline must be in the future");
    }
    if (orderDeadline <= vote.orderDeadline) {
      throw badRequest("The new order deadline must be later than the current deadline");
    }

    const updated = await prisma.vote.update({
      where: { id: vote.id },
      data: { orderDeadline, updatedBy: user.id },
      include: voteDetailInclude,
    });

    res.json({ vote: serializeVote(updated, { userId: user.id }) });
  } catch (err) {
    next(err);
  }
});

router.get("/votes/:id/orders/me", async (req, res, next) => {
  try {
    const userId = req.currentUser!.id;
    const { vote } = await getVoteAccess(userId, req.params.id);
    const [detail, order] = await Promise.all([
      loadVoteDetail(vote.id),
      prisma.voteOrder.findUnique({
        where: { voteId_userId: { voteId: vote.id, userId } },
        include: { items: true },
      }),
    ]);
    res.json({
      vote: serializeVote(detail, { userId }),
      order: order
        ? {
            id: order.id,
            submittedAt: order.submittedAt.toISOString(),
            updatedAt: order.updatedAt.toISOString(),
            items: order.items.map((i) => ({
              id: i.id,
              itemType: i.itemType,
              name: i.name,
              qty: i.qty,
              note: i.note,
            })),
          }
        : null,
    });
  } catch (err) {
    next(err);
  }
});

router.put("/votes/:id/orders/me", async (req, res, next) => {
  try {
    const userId = req.currentUser!.id;
    const { vote, isDisabled } = await getVoteAccess(userId, req.params.id);
    if (isDisabled) {
      throw forbidden("Akun kamu sedang dinonaktifkan sementara untuk dineout ini");
    }
    const status = voteStatusAt(
      new Date(),
      vote.voteDeadline,
      vote.orderDeadline,
      await hasVoteMenu(vote),
    );
    if (status === "open") {
      throw badRequest("The order form opens after the voting deadline passes");
    }
    if (status === "pending") {
      throw badRequest("The menu isn’t uploaded yet. The order form opens once an admin uploads it");
    }
    if (status === "closed") {
      throw badRequest("The order deadline has passed");
    }

    const input = submitOrderSchema.parse(req.body);
    const normalized = input.items.map((item) => ({
      itemType: item.itemType,
      name: item.name,
      qty: item.qty,
      note: item.note?.trim() || null,
    }));

    const order = await prisma.$transaction(async (tx) => {
      const existing = await tx.voteOrder.findUnique({
        where: { voteId_userId: { voteId: vote.id, userId } },
      });
      const orderId = existing?.id ?? randomId();
      if (existing) {
        await tx.voteOrderItem.deleteMany({ where: { orderId } });
        await tx.voteOrder.update({
          where: { id: orderId },
          data: { updatedAt: new Date() },
        });
      } else {
        await tx.voteOrder.create({
          data: { id: orderId, voteId: vote.id, userId },
        });
      }
      await tx.voteOrderItem.createMany({
        data: normalized.map((item) => ({
          id: randomId(),
          orderId,
          itemType: item.itemType,
          name: item.name,
          qty: item.qty,
          note: item.note,
        })),
      });
      return tx.voteOrder.findUniqueOrThrow({
        where: { id: orderId },
        include: { items: true },
      });
    });

    res.json({
      order: {
        id: order.id,
        submittedAt: order.submittedAt.toISOString(),
        updatedAt: order.updatedAt.toISOString(),
        items: order.items.map((i) => ({
          id: i.id,
          itemType: i.itemType,
          name: i.name,
          qty: i.qty,
          note: i.note,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get("/votes/:id/orders", async (req, res, next) => {
  try {
    const userId = req.currentUser!.id;
    const { vote, role } = await getVoteAccess(userId, req.params.id);
    if (role !== "admin" && role !== "mod") {
      throw forbidden("Only admins and mods can view the order recap");
    }

    const members = await prisma.groupMember.findMany({
      where: { groupId: vote.groupId },
      include: { user: { select: { id: true, displayName: true } } },
    });
    const [detail, orders] = await Promise.all([
      loadVoteDetail(vote.id),
      prisma.voteOrder.findMany({
        where: { voteId: vote.id },
        include: {
          user: { select: { id: true, displayName: true } },
          items: true,
        },
        orderBy: { submittedAt: "asc" },
      }),
    ]);

    const ordererIds = new Set(orders.map((o) => o.userId));
    const notOrdered = members
      .filter((m) => !m.isDisabled && !ordererIds.has(m.userId))
      .map((m) => ({
        userId: m.userId,
        displayName: m.user.displayName,
        username: m.username,
      }))
      .sort((a, b) => a.displayName.localeCompare(b.displayName));

    const foodItems = orders.reduce(
      (sum, o) => sum + o.items.filter((i) => i.itemType === "food").length,
      0,
    );
    const drinkItems = orders.reduce(
      (sum, o) => sum + o.items.filter((i) => i.itemType === "drink").length,
      0,
    );

    res.json({
      vote: serializeVote(detail, { userId, orderCount: orders.length }),
      orders: orders.map((o) => ({
        id: o.id,
        userId: o.userId,
        displayName: o.user.displayName,
        username: members.find((m) => m.userId === o.userId)?.username ?? null,
        submittedAt: o.submittedAt.toISOString(),
        updatedAt: o.updatedAt.toISOString(),
        items: o.items.map((i) => ({
          id: i.id,
          itemType: i.itemType,
          name: i.name,
          qty: i.qty,
          note: i.note,
        })),
      })),
      notOrdered,
      totals: { foodItems, drinkItems, people: orders.length },
    });
  } catch (err) {
    next(err);
  }
});

export { router as votesRouter };
