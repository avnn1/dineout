import type { GroupRole, Vote } from "@prisma/client";
import { resolveVoteWinner, voteStatusAt } from "@dineout/shared";
import { prisma } from "../db/prisma.js";
import { forbidden, notFound } from "../lib/errors.js";

export async function getGroupMembership(
  userId: string,
  groupId: string,
): Promise<GroupRole | null> {
  const row = await prisma.groupMember.findUnique({
    where: { groupId_userId: { groupId, userId } },
    select: { role: true },
  });
  return row?.role ?? null;
}

export async function assertGroupMember(userId: string, groupId: string): Promise<GroupRole> {
  const role = await getGroupMembership(userId, groupId);
  if (!role) throw forbidden("Anda bukan anggota grup ini");
  return role;
}

export async function assertGroupRole(
  userId: string,
  groupId: string,
  roles: GroupRole[],
): Promise<GroupRole> {
  const role = await assertGroupMember(userId, groupId);
  if (!roles.includes(role)) throw forbidden("Role Anda tidak diizinkan untuk aksi ini");
  return role;
}

export async function getVoteAccess(
  userId: string,
  voteId: string,
): Promise<{ vote: Vote; role: GroupRole }> {
  const vote = await prisma.vote.findUnique({ where: { id: voteId } });
  if (!vote) throw notFound("Voting tidak ditemukan");
  const role = await assertGroupMember(userId, vote.groupId);
  return { vote, role };
}

export function voteImageUrl(path: string | null): string | null {
  return path ? `/uploads/${path}` : null;
}

export type VoteWithOptions = Vote & {
  options?: Array<{ id: string; name: string; mapsUrl: string; sortOrder: number }>;
  ballots?: Array<{ optionId: string; userId: string }>;
};

/** Bentuk data voting yang dikirim ke frontend, termasuk hasil voting tempat. */
export function serializeVote(
  vote: VoteWithOptions,
  extras: { userId?: string; orderCount?: number; hasMyOrder?: boolean } = {},
) {
  const options = [...(vote.options ?? [])].sort(
    (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name),
  );
  const ballots = vote.ballots ?? [];
  const menuUploaded = Boolean(vote.menuText || vote.menuImagePath);
  const winnerOptionId = resolveVoteWinner(
    new Date(),
    vote.voteDeadline,
    options.map((option) => option.id),
    ballots.map((ballot) => ballot.optionId),
    vote.winnerOptionId,
  );
  const winner = winnerOptionId
    ? options.find((option) => option.id === winnerOptionId) ?? null
    : null;

  const countMap = new Map<string, number>();
  for (const ballot of ballots) {
    countMap.set(ballot.optionId, (countMap.get(ballot.optionId) ?? 0) + 1);
  }

  return {
    id: vote.id,
    groupId: vote.groupId,
    storeName: winner?.name ?? vote.storeName,
    mapsUrl: winner?.mapsUrl ?? vote.mapsUrl,
    menuText: vote.menuText,
    menuImageUrl: voteImageUrl(vote.menuImagePath),
    menuUploaded,
    voteDeadline: vote.voteDeadline.toISOString(),
    orderDeadline: vote.orderDeadline?.toISOString() ?? null,
    status: voteStatusAt(new Date(), vote.voteDeadline, vote.orderDeadline, menuUploaded),
    options: options.map((option) => ({
      id: option.id,
      name: option.name,
      mapsUrl: option.mapsUrl,
      voteCount: countMap.get(option.id) ?? 0,
      isWinner: option.id === winnerOptionId,
    })),
    winnerOptionId,
    myOptionId: extras.userId
      ? ballots.find((ballot) => ballot.userId === extras.userId)?.optionId ?? null
      : null,
    totalVotes: ballots.length,
    createdAt: vote.createdAt.toISOString(),
    updatedAt: vote.updatedAt.toISOString(),
    createdBy: vote.createdBy,
    ...(extras.orderCount !== undefined ? { orderCount: extras.orderCount } : {}),
    ...(extras.hasMyOrder !== undefined ? { hasMyOrder: extras.hasMyOrder } : {}),
  };
}
