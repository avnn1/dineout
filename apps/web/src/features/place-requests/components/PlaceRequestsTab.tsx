import { Check, ExternalLink, FileText, MapPin, Phone, Plus, Trash2, X } from "lucide-react";
import type { PlaceRequestStatus } from "@dineout/shared";
import { useAuth } from "../../auth/use-auth";
import { Badge } from "../../../components/ui/badge";
import { Button } from "../../../components/ui/button";
import { EmptyState, LoadingBlock } from "../../../components/ui/feedback";
import { errorMessage } from "../../../lib/api";
import { toast } from "../../../lib/store";
import { formatDateShort, hostOf } from "../../../lib/utils";
import {
  useDeletePlaceRequest,
  usePlaceRequests,
  useReviewPlaceRequest,
} from "../queries";

const statusBadge: Record<
  PlaceRequestStatus,
  { label: string; variant: "warning" | "success" | "danger" }
> = {
  pending: { label: "Menunggu", variant: "warning" },
  approved: { label: "Disetujui", variant: "success" },
  rejected: { label: "Ditolak", variant: "danger" },
};

export function PlaceRequestsTab({
  groupId,
  canReview,
  onRequestNew,
}: {
  groupId: string;
  canReview: boolean;
  onRequestNew: () => void;
}) {
  const { me } = useAuth();
  const requests = usePlaceRequests(groupId);
  const reviewMutation = useReviewPlaceRequest(groupId);
  const deleteMutation = useDeletePlaceRequest(groupId);

  if (requests.isLoading) return <LoadingBlock label="Memuat request" />;

  if (!requests.data || requests.data.requests.length === 0) {
    return (
      <EmptyState
        icon={<MapPin className="h-6 w-6" />}
        title="Belum ada request tempat"
        description="Anggota bisa mengusulkan tempat makan baru, lalu admin yang menyetujui."
        action={
          <Button size="sm" onClick={onRequestNew}>
            <Plus className="h-3.5 w-3.5" /> Request place
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-3">
      {requests.data.requests.map((item) => {
        const info = statusBadge[item.status];
        const canDelete =
          canReview || (item.requestedBy.userId === me?.user.id && item.status === "pending");

        return (
          <div
            key={item.id}
            className="rounded-xl border border-border bg-card p-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="truncate text-[15px] font-semibold tracking-tight">{item.name}</h3>
                  <Badge variant={info.variant}>{info.label}</Badge>
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-muted-foreground">
                  <a
                    href={item.mapsUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="t-link inline-flex items-center gap-1 font-medium text-primary"
                  >
                    <MapPin className="h-3.5 w-3.5" /> {hostOf(item.mapsUrl)}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                  {item.contact ? (
                    <span className="inline-flex items-center gap-1">
                      <Phone className="h-3.5 w-3.5" /> {item.contact}
                    </span>
                  ) : null}
                </div>

                {item.menuFileUrl ? (
                  item.menuFileType === "pdf" ? (
                    <a
                      href={item.menuFileUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="t-btn inline-flex items-center gap-1.5 rounded-md border border-border bg-muted/40 px-3 py-2 text-[13px] font-medium text-foreground hover:bg-muted"
                    >
                      <FileText className="h-4 w-4 text-primary" />
                      <span className="max-w-[220px] truncate">
                        {item.menuFileName ?? "Menu PDF"}
                      </span>
                      <ExternalLink className="h-3 w-3 text-muted-foreground" />
                    </a>
                  ) : (
                    <a
                      href={item.menuFileUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="t-media-zoom inline-block rounded-lg border border-border bg-muted/30"
                    >
                      <img
                        src={item.menuFileUrl}
                        alt={`Menu ${item.name}`}
                        className="max-h-48 object-contain"
                      />
                    </a>
                  )
                ) : null}

                <p className="text-2xs text-muted-foreground">
                  Diajukan oleh {item.requestedBy.displayName}
                  {item.requestedBy.username ? ` (@${item.requestedBy.username})` : ""} ·{" "}
                  {formatDateShort(item.createdAt)}
                  {item.reviewedBy
                    ? ` · ${item.status === "approved" ? "Disetujui" : "Ditolak"} oleh ${item.reviewedBy.displayName}`
                    : ""}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {canReview && item.status === "pending" ? (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-success hover:text-success"
                      disabled={reviewMutation.isPending}
                      onClick={() =>
                        reviewMutation.mutate(
                          { id: item.id, status: "approved" },
                          {
                            onSuccess: () => toast("Request disetujui", { variant: "success" }),
                            onError: (err) => toast(errorMessage(err), { variant: "error" }),
                          },
                        )
                      }
                    >
                      <Check className="h-3.5 w-3.5" /> Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-destructive hover:text-destructive"
                      disabled={reviewMutation.isPending}
                      onClick={() =>
                        reviewMutation.mutate(
                          { id: item.id, status: "rejected" },
                          {
                            onSuccess: () => toast("Request ditolak", { variant: "success" }),
                            onError: (err) => toast(errorMessage(err), { variant: "error" }),
                          },
                        )
                      }
                    >
                      <X className="h-3.5 w-3.5" /> Reject
                    </Button>
                  </>
                ) : null}
                {canDelete ? (
                  <Button
                    size="icon"
                    variant="ghost"
                    className="text-muted-foreground hover:text-destructive"
                    aria-label="Hapus request"
                    title="Hapus request"
                    disabled={deleteMutation.isPending}
                    onClick={() =>
                      deleteMutation.mutate(item.id, {
                        onSuccess: () => toast("Request dihapus", { variant: "success" }),
                        onError: (err) => toast(errorMessage(err), { variant: "error" }),
                      })
                    }
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                ) : null}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
