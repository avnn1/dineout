import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { BillResponse, CreateBillInput } from "@dineout/shared";
import { api } from "../../lib/api";

export interface BillListItem {
  id: string;
  voteId: string;
  summaryId: string;
  createdAt: string;
  createdBy: string;
  totalUsers: number;
  totalPayable: number;
}

export function useBill(billId: string | undefined) {
  return useQuery({
    queryKey: ["bill", billId],
    queryFn: () => api.get<{ bill: BillResponse }>(`/bills/${billId}`),
    enabled: Boolean(billId),
  });
}

export function useVoteBills(voteId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: ["vote", voteId, "bills"],
    queryFn: () => api.get<{ bills: BillListItem[] }>(`/votes/${voteId}/bills`),
    enabled: Boolean(voteId) && enabled,
  });
}

export function useCreateBill(summaryId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateBillInput) =>
      api.post<{ bill: BillResponse }>(`/summaries/${summaryId}/bills`, payload),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["vote", data.bill.voteId, "bills"] });
    },
  });
}

export function useSetBillUserPayment(billId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, isPaid }: { userId: string; isPaid: boolean }) =>
      api.patch<{ user: { userId: string; isPaid: boolean; paidAt: string | null } }>(
        `/bills/${billId}/users/${userId}/payment`,
        { isPaid },
      ),
    onSuccess: (data) => {
      queryClient.setQueryData<{ bill: BillResponse }>(["bill", billId], (prev) => {
        if (!prev) return prev;
        return {
          bill: {
            ...prev.bill,
            users: prev.bill.users.map((u) =>
              u.userId === data.user.userId
                ? { ...u, isPaid: data.user.isPaid, paidAt: data.user.paidAt }
                : u,
            ),
          },
        };
      });
    },
  });
}
