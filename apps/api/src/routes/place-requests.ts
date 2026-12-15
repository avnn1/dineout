import { Router } from "express";
import {
  createPlaceRequestSchema,
  reviewPlaceRequestSchema,
  uuidSchema,
  type PlaceRequestItem,
} from "@dineout/shared";
import { prisma } from "../db/prisma.js";
import { randomId } from "../lib/crypto.js";
import { badRequest, forbidden, notFound } from "../lib/errors.js";
import {
  deleteMenuImage,
  saveRequestMenuFile,
  uploadRequestMenuFile,
} from "../lib/upload.js";
import { requireActiveMember, requireAuth, requireGroupMember } from "../middleware/auth.js";
import { getGroupMembership, voteImageUrl } from "../services/access.js";

const router = Router();
router.use(requireAuth);

const requestInclude = {
  requestedBy: {
    select: {
      id: true,
      displayName: true,
      memberships: { select: { groupId: true, username: true } },
    },
  },
  reviewedBy: { select: { id: true, displayName: true } },
} as const;

function serializeRequest(
  row: {
    id: string;
    groupId: string;
    name: string;
    mapsUrl: string;
    contact: string | null;
    menuFilePath: string | null;
    menuFileType: string | null;
    menuFileName: string | null;
    status: "pending" | "approved" | "rejected";
    reviewedAt: Date | null;
    createdAt: Date;
    requestedBy: {
      id: string;
      displayName: string;
      memberships: Array<{ groupId: string; username: string | null }>;
    };
    reviewedBy: { id: string; displayName: string } | null;
  },
): PlaceRequestItem {
  return {
    id: row.id,
    groupId: row.groupId,
    name: row.name,
    mapsUrl: row.mapsUrl,
    contact: row.contact,
    menuFileUrl: voteImageUrl(row.menuFilePath),
    menuFileType:
      row.menuFileType === "pdf" ? "pdf" : row.menuFileType === "image" ? "image" : null,
    menuFileName: row.menuFileName,
    status: row.status,
    requestedBy: {
      userId: row.requestedBy.id,
      displayName: row.requestedBy.displayName,
      username:
        row.requestedBy.memberships.find((m) => m.groupId === row.groupId)?.username ?? null,
    },
    reviewedBy: row.reviewedBy
      ? { userId: row.reviewedBy.id, displayName: row.reviewedBy.displayName }
      : null,
    reviewedAt: row.reviewedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

router.get("/groups/:groupId/place-requests", requireGroupMember(), async (req, res, next) => {
  try {
    const rows = await prisma.placeRequest.findMany({
      where: { groupId: req.params.groupId },
      include: requestInclude,
      orderBy: { createdAt: "desc" },
    });

    const order = { pending: 0, approved: 1, rejected: 2 } as const;
    rows.sort((a, b) => order[a.status] - order[b.status]);

    res.json({ requests: rows.map(serializeRequest) });
  } catch (err) {
    next(err);
  }
});

router.post(
  "/groups/:groupId/place-requests",
  requireGroupMember(),
  requireActiveMember,
  uploadRequestMenuFile.single("menuFile"),
  async (req, res, next) => {
    let savedPath: string | null = null;
    try {
      const input = createPlaceRequestSchema.parse(req.body);
      let fileType: "image" | "pdf" | null = null;
      let fileName: string | null = null;

      if (req.file) {
        const stored = await saveRequestMenuFile(req.file);
        savedPath = stored.path;
        fileType = stored.fileType;
        fileName = stored.fileName;
      }

      const created = await prisma.placeRequest.create({
        data: {
          id: randomId(),
          groupId: req.params.groupId,
          requestedById: req.currentUser!.id,
          name: input.name,
          mapsUrl: input.mapsUrl,
          contact: input.contact ?? null,
          menuFilePath: savedPath,
          menuFileType: fileType,
          menuFileName: fileName,
          status: "pending",
        },
        include: requestInclude,
      });

      res.status(201).json({ request: serializeRequest(created) });
    } catch (err) {
      if (savedPath) await deleteMenuImage(savedPath);
      next(err);
    }
  },
);

router.patch("/place-requests/:id/review", async (req, res, next) => {
  try {
    const id = uuidSchema.parse(req.params.id);
    const input = reviewPlaceRequestSchema.parse(req.body);

    const existing = await prisma.placeRequest.findUnique({ where: { id } });
    if (!existing) throw notFound("Request tempat tidak ditemukan");

    const membership = await getGroupMembership(req.currentUser!.id, existing.groupId);
    if (!membership) throw forbidden("Kamu bukan anggota grup ini");
    if (membership.role !== "admin") throw forbidden("Hanya admin yang bisa menyetujui request tempat");

    const updated = await prisma.placeRequest.update({
      where: { id },
      data: {
        status: input.status,
        reviewedById: req.currentUser!.id,
        reviewedAt: new Date(),
      },
      include: requestInclude,
    });

    res.json({ request: serializeRequest(updated) });
  } catch (err) {
    next(err);
  }
});

router.delete("/place-requests/:id", async (req, res, next) => {
  try {
    const id = uuidSchema.parse(req.params.id);
    const existing = await prisma.placeRequest.findUnique({ where: { id } });
    if (!existing) throw notFound("Request tempat tidak ditemukan");

    const membership = await getGroupMembership(req.currentUser!.id, existing.groupId);
    if (!membership) throw forbidden("Kamu bukan anggota grup ini");
    if (membership.isDisabled) {
      throw forbidden("Akun kamu sedang dinonaktifkan sementara untuk dineout ini");
    }

    const isOwnerPending =
      existing.requestedById === req.currentUser!.id && existing.status === "pending";
    if (membership.role !== "admin" && !isOwnerPending) {
      throw badRequest("Request ini tidak bisa dihapus");
    }

    await prisma.placeRequest.delete({ where: { id } });
    if (existing.menuFilePath) {
      await deleteMenuImage(existing.menuFilePath);
    }
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

export { router as placeRequestsRouter };
