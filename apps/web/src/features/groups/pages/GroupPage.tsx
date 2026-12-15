import { useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, MapPinPlus, Plus, UserPlus, UsersRound } from "lucide-react";
import { useGroup } from "../queries";
import { useGroupVotes } from "../../votes/queries";
import { usePlaceRequests } from "../../place-requests/queries";
import { Button } from "../../../components/ui/button";
import { Badge, RoleBadge } from "../../../components/ui/badge";
import { Tabs } from "../../../components/ui/tabs";
import { EmptyState, LoadingBlock } from "../../../components/ui/feedback";
import { VoteCard } from "../../votes/components/VoteCard";
import { MembersTab } from "../components/MembersTab";
import { BulkMembersDialog } from "../components/BulkMembersDialog";
import { PlaceRequestsTab } from "../../place-requests/components/PlaceRequestsTab";
import { PlaceRequestDialog } from "../../place-requests/components/PlaceRequestDialog";
import { FormError } from "../../../components/ui/form";

export function GroupPage() {
  const { groupId } = useParams<{ groupId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const group = useGroup(groupId);
  const votes = useGroupVotes(groupId);
  const placeRequests = usePlaceRequests(groupId);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [requestOpen, setRequestOpen] = useState(false);

  const tab = searchParams.get("tab") ?? "active";
  const role = group.data?.group.role;
  const isDisabled = Boolean(group.data?.group.isDisabled);
  const canManageVotes = (role === "admin" || role === "mod") && !isDisabled;
  const isGroupAdmin = role === "admin";

  const activeVotes = votes.data?.votes.filter((v) => v.status !== "closed") ?? [];
  const historyVotes = votes.data?.votes.filter((v) => v.status === "closed") ?? [];
  const pendingRequests =
    placeRequests.data?.requests.filter((r) => r.status === "pending").length ?? 0;

  if (!groupId) return null;

  return (
    <div className="space-y-5">
      <Link
        to="/"
        className="t-link inline-flex items-center gap-1.5 text-[13px] font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Semua grup
      </Link>

      <div className="t-enter flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="truncate text-2xl font-semibold tracking-[-0.025em]">
              {group.data?.group.name ?? "Memuat…"}
            </h1>
            {role ? <RoleBadge role={role} /> : null}
          </div>
          <p className="mt-1 flex items-center gap-3 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <UsersRound className="h-3.5 w-3.5" />{" "}
              <span className="nums">{group.data?.group.memberCount ?? 0}</span> anggota
            </span>
            <span className="nums">{group.data?.group.voteCount ?? 0} voting</span>
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {tab === "requests" && !isDisabled ? (
            <Button size="sm" onClick={() => setRequestOpen(true)}>
              <MapPinPlus className="h-3.5 w-3.5" /> Request place
            </Button>
          ) : null}
          {tab === "members" && isGroupAdmin ? (
            <Button variant="outline" size="sm" onClick={() => setBulkOpen(true)}>
              <UserPlus className="h-3.5 w-3.5" /> Add members
            </Button>
          ) : null}
          {tab !== "members" && tab !== "requests" && !isDisabled ? (
            <Button variant="outline" size="sm" onClick={() => setRequestOpen(true)}>
              <MapPinPlus className="h-3.5 w-3.5" /> Request place
            </Button>
          ) : null}
          {tab !== "members" && tab !== "requests" && canManageVotes ? (
            <Link to={`/groups/${groupId}/votes/new`}>
              <Button size="sm">
                <Plus className="h-3.5 w-3.5" /> New vote
              </Button>
            </Link>
          ) : null}
        </div>
      </div>

      {isDisabled ? (
        <div className="rounded-md border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-[13px] text-amber-800">
          Akun kamu sedang dinonaktifkan sementara untuk dineout ini. Kamu tidak bisa ikut vote, request tempat, atau mengisi pesanan.
        </div>
      ) : null}

      {group.isError ? (
        <FormError>Gagal memuat grup. Pastikan kamu terdaftar sebagai anggota.</FormError>
      ) : null}

      <Tabs
        items={[
          { value: "active", label: "Aktif", count: activeVotes.length },
          { value: "history", label: "Riwayat", count: historyVotes.length },
          { value: "requests", label: "Request", count: pendingRequests },
          { value: "members", label: "Anggota", count: group.data?.group.memberCount },
        ]}
        value={tab}
        onChange={(value) => setSearchParams(value === "active" ? {} : { tab: value })}
      />

      {tab === "active" ? (
        votes.isLoading ? (
          <LoadingBlock label="Memuat voting" />
        ) : activeVotes.length === 0 ? (
          <EmptyState
            icon={<Badge variant="outline">Kosong</Badge>}
            title="Belum ada voting aktif"
            description={
              canManageVotes
                ? "Buat voting baru dan atur batas waktu pilih tempat."
                : "Tunggu admin atau mod memulai voting baru."
            }
            action={
              canManageVotes ? (
                <Link to={`/groups/${groupId}/votes/new`}>
                  <Button size="sm">
                    <Plus className="h-3.5 w-3.5" /> New vote
                  </Button>
                </Link>
              ) : undefined
            }
          />
        ) : (
          <div className="grid gap-3">
            {activeVotes.map((vote) => (
              <VoteCard key={vote.id} vote={vote} />
            ))}
          </div>
        )
      ) : null}

      {tab === "history" ? (
        votes.isLoading ? (
          <LoadingBlock label="Memuat riwayat" />
        ) : historyVotes.length === 0 ? (
          <EmptyState title="Belum ada riwayat" description="Voting yang sudah selesai muncul di sini." />
        ) : (
          <div className="grid gap-3">
            {historyVotes.map((vote) => (
              <VoteCard key={vote.id} vote={vote} />
            ))}
          </div>
        )
      ) : null}

      {tab === "requests" ? (
        <PlaceRequestsTab
          groupId={groupId}
          canReview={Boolean(isGroupAdmin)}
          onRequestNew={() => setRequestOpen(true)}
        />
      ) : null}

      {tab === "members" ? <MembersTab groupId={groupId} canManage={Boolean(isGroupAdmin)} /> : null}

      <BulkMembersDialog open={bulkOpen} onClose={() => setBulkOpen(false)} groupId={groupId} />
      <PlaceRequestDialog open={requestOpen} onClose={() => setRequestOpen(false)} groupId={groupId} />
    </div>
  );
}
