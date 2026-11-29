import { Router } from "express";
import {
  castBallotSchema,
  createVoteSchema,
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
import { deleteMenuImage, saveMenuImage, uploadMenuImage } from "../lib/upload.js";
import { requireAuth, requireGroupMember, requireGroupRole } from "../middleware/auth.js";
import { getVoteAccess, serializeVote } from "../services/access.js";

const router = Router();
router.use(requireAuth);

function parseDeadline(value: string, label: string): Date {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw badRequest(`${label} tidak valid`);
  return date;
}

async function loadVoteDetail(voteId: string) {
  return prisma.vote.findUniqueOrThrow({
    where: { id: voteId },
    include: {
      options: true,
      ballots: { select: { optionId: true, userId: true } },
    },
  });
}

/* -------------------------------------------------- daftar & buat voting */

router.get("/groups/:groupId/votes", requireGroupMember(), async (req, res, next) => {
  try {
    const userId = req.currentUser!.id;
    const votes = await prisma.vote.findMany({
      where: { groupId: req.params.groupId },
      orderBy: { createdAt: "desc" },
      include: {
        _count: { select: { orders: true } },
        orders: { where: { userId }, select: { id: true } },
        options: true,
        ballots: { select: { optionId: true, userId: true } },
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
  async (req, res, next) => {
    try {
      const user = req.currentUser!;
      const input = createVoteSchema.parse(req.body);
      const voteDeadline = parseDeadline(input.voteDeadline, "Batas voting");
      if (voteDeadline <= new Date()) {
        throw badRequest("Batas voting harus setelah waktu sekarang");
      }

      const vote = await prisma.$transaction(async (tx) => {
        const voteId = randomId();
        await tx.vote.create({
          data: {
            id: voteId,
            groupId: req.params.groupId,
            // Nama toko diisi otomatis setelah pemenang voting diketahui.
            storeName: "Voting tempat makan",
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
            ballots: { select: { optionId: true, userId: true } },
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
    const { vote, role } = await getVoteAccess(userId, req.params.id);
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
    });
  } catch (err) {
    next(err);
  }
});

router.patch("/votes/:id", async (req, res, next) => {
  try {
    const user = req.currentUser!;
    const { vote, role } = await getVoteAccess(user.id, req.params.id);
    if (role !== "admin" && role !== "mod") {
      throw forbidden("Role Anda tidak diizinkan untuk aksi ini");
    }
    if (new Date() >= vote.voteDeadline) {
      throw badRequest("Batas voting sudah lewat, voting tidak bisa diedit");
    }

    const input = updateVoteSchema.parse(req.body);
    const voteDeadline = input.voteDeadline
      ? parseDeadline(input.voteDeadline, "Batas voting")
      : vote.voteDeadline;
    if (input.voteDeadline && voteDeadline <= new Date()) {
      throw badRequest("Batas voting baru harus setelah waktu sekarang");
    }

    if (input.options) {
      if (vote.round > 1) {
        throw badRequest("Daftar tempat terkunci pada putaran voting ulang");
      }
      const ballotCount = await prisma.voteBallot.count({ where: { voteId: vote.id } });
      if (ballotCount > 0) {
        throw badRequest("Tempat tidak bisa diubah karena anggota sudah mulai memilih");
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

/* ------------------------------------------------------------ suara tempat */

router.put("/votes/:id/ballot", async (req, res, next) => {
  try {
    const userId = req.currentUser!.id;
    const { vote } = await getVoteAccess(userId, req.params.id);
    if (new Date() >= vote.voteDeadline) {
      throw badRequest("Batas voting sudah lewat, pilihan tidak bisa diubah");
    }

    const input = castBallotSchema.parse(req.body);
    const option = await prisma.voteOption.findFirst({
      where: { id: input.optionId, voteId: vote.id, eliminatedRound: null },
      select: { id: true },
    });
    if (!option) throw badRequest("Tempat tidak ditemukan pada putaran voting ini");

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
    const { vote } = await getVoteAccess(userId, req.params.id);
    if (new Date() >= vote.voteDeadline) {
      throw badRequest("Batas voting sudah lewat, pilihan tidak bisa diubah");
    }

    await prisma.voteBallot.deleteMany({ where: { voteId: vote.id, userId } });
    const updated = await loadVoteDetail(vote.id);
    res.json({ vote: serializeVote(updated, { userId }) });
  } catch (err) {
    next(err);
  }
});

/* -------------------------------------------------- putaran voting ulang */

router.post("/votes/:id/runoff", async (req, res, next) => {
  try {
    const user = req.currentUser!;
    const { vote, role } = await getVoteAccess(user.id, req.params.id);
    if (role !== "admin" && role !== "mod") {
      throw forbidden("Role Anda tidak diizinkan untuk aksi ini");
    }
    const now = new Date();
    if (now < vote.voteDeadline) {
      throw badRequest("Batas voting belum lewat, putaran baru belum bisa dibuka");
    }
    if (vote.menuText || vote.menuImagePath) {
      throw badRequest("Menu sudah diunggah, voting tidak bisa diulang");
    }

    const input = startRunoffSchema.parse(req.body);
    const voteDeadline = parseDeadline(input.voteDeadline, "Batas voting putaran baru");
    if (voteDeadline <= now) {
      throw badRequest("Batas voting putaran baru harus setelah waktu sekarang");
    }

    const detail = await loadVoteDetail(vote.id);
    const active = detail.options.filter((option) => option.eliminatedRound === null);
    if (active.length < 2) {
      throw badRequest("Tempat yang tersisa tidak cukup untuk putaran baru");
    }

    const activeIds = active.map((option) => option.id);
    const { max, leaders, counts } = tallyVotes(
      activeIds,
      detail.ballots.map((ballot) => ballot.optionId),
    );
    if (max > 0 && leaders.length === 1) {
      throw badRequest("Voting sudah punya pemenang. Lanjut unggah menu");
    }

    // Tanpa suara sama sekali, semua tempat aktif ikut dipilih ulang.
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
        include: {
          options: true,
          ballots: { select: { optionId: true, userId: true } },
        },
      });
    });

    res.json({ vote: serializeVote(updated, { userId: user.id }) });
  } catch (err) {
    next(err);
  }
});

/* --------------------------------------------------- menu tempat pemenang */

router.put("/votes/:id/menu", uploadMenuImage.single("menuImage"), async (req, res, next) => {
  let savedImage: string | null = null;
  let oldImage: string | null = null;
  try {
    const user = req.currentUser!;
    const { vote, role } = await getVoteAccess(user.id, req.params.id);
    if (role !== "admin" && role !== "mod") {
      throw forbidden("Role Anda tidak diizinkan untuk aksi ini");
    }
    const now = new Date();
    if (now < vote.voteDeadline) {
      throw badRequest("Menu diunggah setelah batas voting dan tempat pemenang ditentukan");
    }
    const menuUploaded = Boolean(vote.menuText || vote.menuImagePath);
    if (menuUploaded && vote.orderDeadline && now >= vote.orderDeadline) {
      throw badRequest("Voting ini sudah selesai");
    }

    const input = uploadVoteMenuSchema.parse(req.body);
    const orderDeadline = parseDeadline(input.orderDeadline, "Batas isi form");
    if (orderDeadline <= now) {
      throw badRequest("Batas isi form harus setelah waktu sekarang");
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
          ? "Voting ini belum punya tempat pilihan"
          : "Voting belum punya pemenang. Buka putaran voting ulang bila suara seri",
      );
    }
    const winner = detail.options.find((option) => option.id === winnerOptionId);
    if (!winner) throw badRequest("Tempat pemenang tidak ditemukan pada voting ini");

    const menuText = input.menuText?.trim() || null;
    if (req.file) {
      savedImage = await saveMenuImage(req.file.buffer);
      oldImage = detail.menuImagePath;
    }
    const menuImagePath = savedImage ?? detail.menuImagePath;
    if (!menuText && !menuImagePath) {
      throw badRequest("Isi teks menu atau unggah screenshot menu");
    }

    const updated = await prisma.vote.update({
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
      include: {
        options: true,
        ballots: { select: { optionId: true, userId: true } },
      },
    });

    if (oldImage && oldImage !== menuImagePath) await deleteMenuImage(oldImage);
    res.json({ vote: serializeVote(updated, { userId: user.id }) });
  } catch (err) {
    if (savedImage) await deleteMenuImage(savedImage);
    next(err);
  }
});

/* --------------------------------------------------------- form pesanan */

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
    const { vote } = await getVoteAccess(userId, req.params.id);
    const status = voteStatusAt(
      new Date(),
      vote.voteDeadline,
      vote.orderDeadline,
      Boolean(vote.menuText || vote.menuImagePath),
    );
    if (status === "open") {
      throw badRequest("Form pesanan dibuka setelah batas voting lewat");
    }
    if (status === "pending") {
      throw badRequest("Menu belum diunggah. Form pesanan dibuka setelah admin mengunggah menu");
    }
    if (status === "closed") {
      throw badRequest("Batas isi form sudah lewat");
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
      throw forbidden("Hanya admin dan mod yang bisa melihat rekap pesanan");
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
      .filter((m) => !ordererIds.has(m.userId))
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
