import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { GroupSummary, MemberRow, Role } from "@dineout/shared";
import { api } from "../../lib/api";

export interface GroupDetail {
  id: string;
  name: string;
  adminId: string;
  createdAt: string;
  timezone: string;
  role: Role;
  isDisabled: boolean;
  memberCount: number;
  voteCount: number;
}

export function useGroups() {
  return useQuery({
    queryKey: ["groups"],
    queryFn: () => api.get<{ groups: GroupSummary[] }>("/groups"),
  });
}

export function useGroup(groupId: string | undefined) {
  return useQuery({
    queryKey: ["group", groupId],
    queryFn: () => api.get<{ group: GroupDetail }>(`/groups/${groupId}`),
    enabled: Boolean(groupId),
  });
}

export function useMembers(groupId: string | undefined) {
  return useQuery({
    queryKey: ["group", groupId, "members"],
    queryFn: () => api.get<{ members: MemberRow[] }>(`/groups/${groupId}/members`),
    enabled: Boolean(groupId),
  });
}

export function useCreateGroup() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { name: string }) => api.post<{ group: GroupSummary }>("/groups", input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["groups"] });
    },
  });
}

export interface BulkMemberInput {
  username: string;
  password: string;
  displayName: string;
}

export function useBulkMembers(groupId?: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (members: BulkMemberInput[]) =>
      api.post<{ created: Array<{ userId: string; displayName: string; username: string }> }>(
        groupId ? `/groups/${groupId}/members/bulk` : "/groups/members/bulk",
        { members },
      ),
    onSuccess: () => {
      if (groupId) {
        queryClient.invalidateQueries({ queryKey: ["group", groupId, "members"] });
        queryClient.invalidateQueries({ queryKey: ["group", groupId] });
      } else {
        queryClient.invalidateQueries({ queryKey: ["group"] });
      }
      queryClient.invalidateQueries({ queryKey: ["groups"] });
    },
  });
}

export function useSetMemberRole(groupId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: "mod" | "member" }) =>
      api.patch(`/groups/${groupId}/members/${userId}/role`, { role }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["group", groupId, "members"] });
    },
  });
}

export function useSetMemberStatus(groupId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, isDisabled }: { userId: string; isDisabled: boolean }) =>
      api.patch(`/groups/${groupId}/members/${userId}/status`, { isDisabled }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["group", groupId, "members"] });
      queryClient.invalidateQueries({ queryKey: ["group", groupId] });
      queryClient.invalidateQueries({ queryKey: ["groups"] });
    },
  });
}

export function useResetMemberPassword(groupId: string) {
  return useMutation({
    mutationFn: ({ userId, newPassword }: { userId: string; newPassword: string }) =>
      api.post(`/groups/${groupId}/members/${userId}/password`, { newPassword }),
  });
}

export function useRemoveMember(groupId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, scope }: { userId: string; scope: "group" | "all" }) =>
      api.del(`/groups/${groupId}/members/${userId}?scope=${scope}`),
    onSuccess: (_data, vars) => {
      if (vars.scope === "all") {
        queryClient.invalidateQueries({ queryKey: ["group"] });
      } else {
        queryClient.invalidateQueries({ queryKey: ["group", groupId, "members"] });
        queryClient.invalidateQueries({ queryKey: ["group", groupId] });
      }
      queryClient.invalidateQueries({ queryKey: ["groups"] });
    },
  });
}
