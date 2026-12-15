import { Router } from "express";
import { saveManualSummarySchema, type ItemType } from "@dineout/shared";
import { prisma } from "../db/prisma.js";
import { randomId } from "../lib/crypto.js";
import { badRequest, forbidden, notFound } from "../lib/errors.js";
import { requireAuth } from "../middleware/auth.js";
import { getVoteAccess } from "../services/access.js";

const router = Router();
router.use(requireAuth);

type SummaryRow = {
  id: string;
  voteId: string;
  source: "manual";
  createdAt: Date;
  createdBy: string;
  maker?: { displayName: string } | null;
  items: Array<{ id: string; itemType: ItemType; name: string; totalQty: number }>;
};

function serializeSummary(summary: SummaryRow) {
  return {
    id: summary.id,
    voteId: summary.voteId,
    source: summary.source,
    createdAt: summary.createdAt.toISOString(),
    createdBy: summary.createdBy,
    createdByName: summary.maker?.displayName,
    items: summary.items
      .map((i) => ({ id: i.id, itemType: i.itemType, name: i.name, totalQty: i.totalQty }))
      .sort((a, b) => a.itemType.localeCompare(b.itemType) || a.name.localeCompare(b.name)),
  };
}

router.get("/votes/:id/summaries", async (req, res, next) => {
  try {
    const { vote, role } = await getVoteAccess(req.currentUser!.id, req.params.id);
    if (role !== "admin" && role !== "mod") throw forbidden();

    const summaries = await prisma.orderSummary.findMany({
      where: { voteId: vote.id },
      orderBy: { createdAt: "desc" },
      include: { items: true, maker: { select: { displayName: true } } },
    });
    res.json({ summaries: summaries.map(serializeSummary) });
  } catch (err) {
    next(err);
  }
});

async function saveSummary(
  voteId: string,
  userId: string,
  items: Array<{ itemType: ItemType; name: string; totalQty: number }>,
) {
  const summary = await prisma.$transaction(async (tx) => {
    const created = await tx.orderSummary.create({
      data: {
        id: randomId(),
        voteId,
        source: "manual",
        createdBy: userId,
        items: {
          create: items.map((i) => ({
            id: randomId(),
            itemType: i.itemType,
            name: i.name,
            totalQty: i.totalQty,
          })),
        },
      },
      include: { items: true, maker: { select: { displayName: true } } },
    });
    return created;
  });
  return summary;
}

router.post("/votes/:id/summaries/manual", async (req, res, next) => {
  try {
    const user = req.currentUser!;
    const { vote, role, isDisabled } = await getVoteAccess(user.id, req.params.id);
    if (isDisabled) throw forbidden("Akun kamu sedang dinonaktifkan sementara untuk dineout ini");
    if (role !== "admin" && role !== "mod") throw forbidden();
    if (new Date() < vote.voteDeadline) {
      throw badRequest("Voting is still open. A recap can be created once the voting deadline passes.");
    }
    const input = saveManualSummarySchema.parse(req.body);
    const summary = await saveSummary(vote.id, user.id, input.items);
    res.status(201).json({ summary: serializeSummary(summary) });
  } catch (err) {
    next(err);
  }
});

router.get("/summaries/:id", async (req, res, next) => {
  try {
    const summary = await prisma.orderSummary.findUnique({
      where: { id: req.params.id },
      include: { items: true, maker: { select: { displayName: true } }, vote: true },
    });
    if (!summary) throw notFound("Recap not found");
    const { role } = await getVoteAccess(req.currentUser!.id, summary.voteId);
    if (role !== "admin" && role !== "mod") throw forbidden();
    res.json({ summary: serializeSummary(summary), voteId: summary.voteId });
  } catch (err) {
    next(err);
  }
});

export { router as summariesRouter };
