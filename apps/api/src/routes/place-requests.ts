import { Router } from "express";
import {
  LIMITS,
  createPlaceRequestSchema,
  reviewPlaceRequestSchema,
  uuidSchema,
  type MenuFileItem,
  type PlaceRequestItem,
} from "@dineout/shared";
import { prisma } from "../db/prisma.js";
import { randomId } from "../lib/crypto.js";
import { badRequest, forbidden, notFound } from "../lib/errors.js";
import {
  collectUploadedFiles,
  deleteMenuFiles,
  saveMenuFile,
  uploadRequestMenuFile,
  type StoredMenuFile,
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
  menuFiles: { orderBy: { sortOrder: "asc" as const } },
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
    menuFiles?: Array<{
      id: string;
      filePath: string;
      fileType: string;
      fileName: string;
      sortOrder: number;
    }>;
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
  const storedFiles: MenuFileItem[] = [...(row.menuFiles ?? [])]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((f) => ({
      id: f.id,
      url: voteImageUrl(f.filePath)!,
      fileType: f.fileType === "pdf" ? "pdf" : "image",
      fileName: f.fileName,
    }));
  const menuFiles: MenuFileItem[] =
    storedFiles.length > 0
      ? storedFiles
      : row.menuFilePath
        ? [
            {
              id: "legacy",
              url: voteImageUrl(row.menuFilePath)!,
              fileType: row.menuFileType === "pdf" ? "pdf" : "image",
              fileName: row.menuFileName ?? "Menu",
            },
          ]
        : [];
  const firstFile = menuFiles[0];

  return {
    id: row.id,
    groupId: row.groupId,
    name: row.name,
    mapsUrl: row.mapsUrl,
    contact: row.contact,
    menuFileUrl: firstFile?.url ?? voteImageUrl(row.menuFilePath),
    menuFileType:
      firstFile?.fileType ??
      (row.menuFileType === "pdf" ? "pdf" : row.menuFileType === "image" ? "image" : null),
    menuFileName: firstFile?.fileName ?? row.menuFileName,
    menuFiles,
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
  uploadRequestMenuFile.fields([
    { name: "menuFiles", maxCount: LIMITS.maxMenuFiles },
    { name: "menuFile", maxCount: 1 },
  ]),
  async (req, res, next) => {
    const savedFiles: StoredMenuFile[] = [];
    try {
      const input = createPlaceRequestSchema.parse(req.body);
      const incomingFiles = collectUploadedFiles(req);
      for (const file of incomingFiles) {
        savedFiles.push(await saveMenuFile("requests", file));
      }
      const firstFile = savedFiles[0];

      const created = await prisma.placeRequest.create({
        data: {
          id: randomId(),
          groupId: req.params.groupId,
          requestedById: req.currentUser!.id,
          name: input.name,
          mapsUrl: input.mapsUrl,
          contact: input.contact ?? null,
          menuFilePath: firstFile?.path ?? null,
          menuFileType: firstFile?.fileType ?? null,
          menuFileName: firstFile?.fileName ?? null,
          status: "pending",
          ...(savedFiles.length > 0
            ? {
                menuFiles: {
                  create: savedFiles.map((file, index) => ({
                    id: randomId(),
                    filePath: file.path,
                    fileType: file.fileType,
                    fileName: file.fileName,
                    sortOrder: index,
                  })),
                },
              }
            : {}),
        },
        include: requestInclude,
      });

      res.status(201).json({ request: serializeRequest(created) });
    } catch (err) {
      if (savedFiles.length > 0) await deleteMenuFiles(savedFiles.map((f) => f.path));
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
    const existing = await prisma.placeRequest.findUnique({
      where: { id },
      include: { menuFiles: true },
    });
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
    await deleteMenuFiles([existing.menuFilePath, ...existing.menuFiles.map((f) => f.filePath)]);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

export { router as placeRequestsRouter };
