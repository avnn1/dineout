import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  MyOrderResponse,
  OrderRow,
  OrdersResponse,
  Role,
  VoteOptionInput,
  VoteSummary,
} from "@dineout/shared";
import { api } from "../../lib/api";

export function useGroupVotes(groupId: string | undefined) {
  return useQuery({
    queryKey: ["group", groupId, "votes"],
    queryFn: () => api.get<{ votes: VoteSummary[] }>(`/groups/${groupId}/votes`),
    enabled: Boolean(groupId),
    refetchInterval: 60_000,
  });
}

export function useVote(voteId: string | undefined) {
  return useQuery({
    queryKey: ["vote", voteId],
    queryFn: () => api.get<{ vote: VoteSummary; role: Role; isDisabled?: boolean }>(`/votes/${voteId}`),
    enabled: Boolean(voteId),
    refetchInterval: 60_000,
  });
}

export interface CreateVotePayload {
  options: VoteOptionInput[];
  voteDeadline: string;
}

export interface UpdateVotePayload {
  options?: VoteOptionInput[];
  voteDeadline?: string;
}

export function useCreateVote(groupId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateVotePayload) =>
      api.post<{ vote: VoteSummary }>(`/groups/${groupId}/votes`, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["group", groupId, "votes"] });
      queryClient.invalidateQueries({ queryKey: ["groups"] });
    },
  });
}

export function useUpdateVote(voteId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: UpdateVotePayload) =>
      api.patch<{ vote: VoteSummary }>(`/votes/${voteId}`, payload),
    onSuccess: (data) => {
      queryClient.setQueryData(["vote", voteId], (prev: { vote: VoteSummary; role: Role } | undefined) =>
        prev ? { ...prev, vote: data.vote } : prev,
      );
      queryClient.invalidateQueries({ queryKey: ["group", data.vote.groupId, "votes"] });
      queryClient.invalidateQueries({ queryKey: ["vote", voteId] });
    },
  });
}

export function useCastBallot(voteId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (optionId: string) =>
      api.put<{ vote: VoteSummary }>(`/votes/${voteId}/ballot`, { optionId }),
    onSuccess: (data) => {
      queryClient.setQueryData(["vote", voteId], (prev: { vote: VoteSummary; role: Role } | undefined) =>
        prev ? { ...prev, vote: data.vote } : prev,
      );
      queryClient.invalidateQueries({ queryKey: ["group", data.vote.groupId, "votes"] });
    },
  });
}

export function useRemoveBallot(voteId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.del<{ vote: VoteSummary }>(`/votes/${voteId}/ballot`),
    onSuccess: (data) => {
      queryClient.setQueryData(["vote", voteId], (prev: { vote: VoteSummary; role: Role } | undefined) =>
        prev ? { ...prev, vote: data.vote } : prev,
      );
      queryClient.invalidateQueries({ queryKey: ["group", data.vote.groupId, "votes"] });
    },
  });
}

export interface UploadVoteMenuPayload {
  menuText: string;
  orderDeadline: string;
  menuFiles?: File[];
}

export function useUploadVoteMenu(voteId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: UploadVoteMenuPayload) => {
      const form = new FormData();
      form.append("menuText", payload.menuText);
      form.append("orderDeadline", payload.orderDeadline);
      for (const file of payload.menuFiles ?? []) {
        form.append("menuFiles", file);
      }
      return api.upload<{ vote: VoteSummary }>(`/votes/${voteId}/menu`, form, "PUT");
    },
    onSuccess: (data) => {
      queryClient.setQueryData(["vote", voteId], (prev: { vote: VoteSummary; role: Role } | undefined) =>
        prev ? { ...prev, vote: data.vote } : prev,
      );
      queryClient.invalidateQueries({ queryKey: ["group", data.vote.groupId, "votes"] });
      queryClient.invalidateQueries({ queryKey: ["groups"] });
    },
  });
}

export function useStartRunoff(voteId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: { voteDeadline: string }) =>
      api.post<{ vote: VoteSummary }>(`/votes/${voteId}/runoff`, payload),
    onSuccess: (data) => {
      queryClient.setQueryData(["vote", voteId], (prev: { vote: VoteSummary; role: Role } | undefined) =>
        prev ? { ...prev, vote: data.vote } : prev,
      );
      queryClient.invalidateQueries({ queryKey: ["group", data.vote.groupId, "votes"] });
      queryClient.invalidateQueries({ queryKey: ["vote", voteId] });
      queryClient.invalidateQueries({ queryKey: ["groups"] });
    },
  });
}

export function useExtendOrderDeadline(voteId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: { orderDeadline: string }) =>
      api.patch<{ vote: VoteSummary }>(`/votes/${voteId}/order-deadline`, payload),
    onSuccess: (data) => {
      queryClient.setQueryData(["vote", voteId], (prev: { vote: VoteSummary; role: Role } | undefined) =>
        prev ? { ...prev, vote: data.vote } : prev,
      );
      queryClient.invalidateQueries({ queryKey: ["group", data.vote.groupId, "votes"] });
      queryClient.invalidateQueries({ queryKey: ["vote", voteId] });
      queryClient.invalidateQueries({ queryKey: ["groups"] });
    },
  });
}

export function useMyOrder(voteId: string | undefined) {
  return useQuery({
    queryKey: ["vote", voteId, "my-order"],
    queryFn: () => api.get<MyOrderResponse>(`/votes/${voteId}/orders/me`),
    enabled: Boolean(voteId),
  });
}

export interface OrderItemPayload {
  itemType: "food" | "drink";
  name: string;
  qty: number;
  note?: string;
}

export function useSubmitOrder(voteId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (items: OrderItemPayload[]) =>
      api.put<{ order: unknown }>(`/votes/${voteId}/orders/me`, { items }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["vote", voteId, "my-order"] });
      queryClient.invalidateQueries({ queryKey: ["vote", voteId, "orders"] });
      queryClient.invalidateQueries({ queryKey: ["vote", voteId] });
    },
  });
}

export function useVoteOrders(voteId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: ["vote", voteId, "orders"],
    queryFn: () => api.get<OrdersResponse>(`/votes/${voteId}/orders`),
    enabled: Boolean(voteId) && enabled,
    refetchInterval: 60_000,
  });
}

export type { OrderRow };
