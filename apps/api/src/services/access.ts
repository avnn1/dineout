import type { GroupRole, Vote } from "@prisma/client";
import {
  resolveVoteWinner,
  tallyVotes,
  voteStatusAt,
  type MenuFileItem,
  type VoteVoterSummary,
} from "@dineout/shared";
import { prisma } from "../db/prisma.js";
import { forbidden, notFound } from "../lib/errors.js";

export interface GroupMembershipInfo {
  role: GroupRole;
  isDisabled: boolean;
}

export async function getGroupMembership(
  userId: string,
  groupId: string,
): Promise<GroupMembershipInfo | null> {
  const row = await prisma.groupMember.findUnique({
    where: { groupId_userId: { groupId, userId } },
    select: { role: true, isDisabled: true },
  });
  return row ? { role: row.role, isDisabled: row.isDisabled } : null;
}

export async function assertGroupMember(
  userId: string,
  groupId: string,
): Promise<GroupMembershipInfo> {
  const membership = await getGroupMembership(userId, groupId);
  if (!membership) throw forbidden("You aren’t a member of this group");
  return membership;
}

export async function assertGroupRole(
  userId: string,
  groupId: string,
  roles: GroupRole[],
): Promise<GroupRole> {
  const { role } = await assertGroupMember(userId, groupId);
  if (!roles.includes(role)) throw forbidden("Your role can’t do this");
  return role;
}

export async function getVoteAccess(
  userId: string,
  voteId: string,
): Promise<{ vote: Vote; role: GroupRole; isDisabled: boolean }> {
  const vote = await prisma.vote.findUnique({ where: { id: voteId } });
  if (!vote) throw notFound("Vote not found");
  const { role, isDisabled } = await assertGroupMember(userId, vote.groupId);
  return { vote, role, isDisabled };
}

export function voteImageUrl(path: string | null): string | null {
  if (!path) return null;
  if (/^https?:\/\//i.test(path)) return path;
  return `/uploads/${path}`;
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
  menuFiles?: Array<{
    id: string;
    filePath: string;
    fileType: string;
    fileName: string;
    sortOrder: number;
  }>;
  ballots?: Array<{
    optionId: string;
    userId: string;
    user?: {
      displayName: string;
      memberships?: Array<{ groupId: string; username: string | null }>;
    };
  }>;
};

export const voteBallotsInclude = {
  select: {
    optionId: true,
    userId: true,
    user: {
      select: {
        displayName: true,
        memberships: { select: { groupId: true, username: true } },
      },
    },
  },
} as const;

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
  const storedFiles = [...(vote.menuFiles ?? [])]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map(
      (f): MenuFileItem => ({
        id: f.id,
        url: voteImageUrl(f.filePath)!,
        fileType: f.fileType === "pdf" ? "pdf" : "image",
        fileName: f.fileName,
      }),
    );
  const menuFiles: MenuFileItem[] =
    storedFiles.length > 0
      ? storedFiles
      : vote.menuImagePath
        ? [
            {
              id: "legacy",
              url: voteImageUrl(vote.menuImagePath)!,
              fileType: vote.menuImagePath.toLowerCase().endsWith(".pdf") ? "pdf" : "image",
              fileName: "Menu",
            },
          ]
        : [];
  const menuUploaded = Boolean(vote.menuText || vote.menuImagePath || menuFiles.length > 0);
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

  const votersByOption = new Map<string, VoteVoterSummary[]>();
  for (const ballot of ballots) {
    if (!ballot.user) continue;
    const list = votersByOption.get(ballot.optionId) ?? [];
    list.push({
      userId: ballot.userId,
      displayName: ballot.user.displayName,
      username:
        ballot.user.memberships?.find((m) => m.groupId === vote.groupId)?.username ?? null,
    });
    votersByOption.set(ballot.optionId, list);
  }
  for (const list of votersByOption.values()) {
    list.sort((a, b) => a.displayName.localeCompare(b.displayName));
  }

  return {
    id: vote.id,
    groupId: vote.groupId,
    storeName: winner?.name ?? vote.storeName,
    mapsUrl: winner?.mapsUrl ?? vote.mapsUrl,
    menuText: vote.menuText,
    menuImageUrl: menuFiles.find((f) => f.fileType === "image")?.url ?? voteImageUrl(vote.menuImagePath),
    menuFiles,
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
      voters: votersByOption.get(option.id) ?? [],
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
