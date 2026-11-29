import type { GroupRole, Vote } from "@prisma/client";
import { resolveVoteWinner, tallyVotes, voteStatusAt } from "@dineout/shared";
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
  options?: Array<{
    id: string;
    name: string;
    mapsUrl: string;
    sortOrder: number;
    eliminatedRound: number | null;
    eliminatedVoteCount: number | null;
  }>;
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
  const ballotOptionIds = ballots.map((ballot) => ballot.optionId);
  const activeOptions = options.filter((option) => option.eliminatedRound === null);
  const activeOptionIds = activeOptions.map((option) => option.id);
  const menuUploaded = Boolean(vote.menuText || vote.menuImagePath);
  const now = new Date();
  const winnerOptionId = resolveVoteWinner(
    now,
    vote.voteDeadline,
    activeOptionIds,
    ballotOptionIds,
    vote.winnerOptionId,
  );
  const winner = winnerOptionId
    ? options.find((option) => option.id === winnerOptionId) ?? null
    : null;

  const { leaders, counts } = tallyVotes(activeOptionIds, ballotOptionIds);
  const needsRunoff =
    now.getTime() >= vote.voteDeadline.getTime() && !winnerOptionId && !menuUploaded;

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
    status: voteStatusAt(now, vote.voteDeadline, vote.orderDeadline, menuUploaded),
    round: vote.round,
    options: options.map((option) => ({
      id: option.id,
      name: option.name,
      mapsUrl: option.mapsUrl,
      voteCount:
        option.eliminatedRound === null
          ? counts.get(option.id) ?? 0
          : option.eliminatedVoteCount ?? 0,
      isWinner: option.id === winnerOptionId,
      eliminatedRound: option.eliminatedRound,
    })),
    leaders,
    winnerOptionId,
    needsRunoff,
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
