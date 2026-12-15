import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { PlaceRequestItem } from "@dineout/shared";
import { api } from "../../lib/api";

export function usePlaceRequests(groupId: string | undefined) {
  return useQuery({
    queryKey: ["group", groupId, "place-requests"],
    queryFn: () => api.get<{ requests: PlaceRequestItem[] }>(`/groups/${groupId}/place-requests`),
    enabled: Boolean(groupId),
  });
}

export interface CreatePlaceRequestPayload {
  name: string;
  mapsUrl: string;
  contact?: string;
  menuFiles?: File[];
}

export function useCreatePlaceRequest(groupId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreatePlaceRequestPayload) => {
      const form = new FormData();
      form.append("name", payload.name);
      form.append("mapsUrl", payload.mapsUrl);
      if (payload.contact) form.append("contact", payload.contact);
      for (const file of payload.menuFiles ?? []) {
        form.append("menuFiles", file);
      }
      return api.upload<{ request: PlaceRequestItem }>(`/groups/${groupId}/place-requests`, form, "POST");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["group", groupId, "place-requests"] });
    },
  });
}

export function useReviewPlaceRequest(groupId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: "approved" | "rejected" }) =>
      api.patch<{ request: PlaceRequestItem }>(`/place-requests/${id}/review`, { status }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["group", groupId, "place-requests"] });
    },
  });
}

export function useDeletePlaceRequest(groupId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.del(`/place-requests/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["group", groupId, "place-requests"] });
    },
  });
}
