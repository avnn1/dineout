import { useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { MapPinPlus, Plus, Search, UserPlus, UsersRound, X } from "lucide-react";
import { useGroup } from "../queries";
import { useGroupVotes } from "../../votes/queries";
import { usePlaceRequests } from "../../place-requests/queries";
import { BackButton } from "../../../components/ui/back-button";
import { Button } from "../../../components/ui/button";
import { Badge, RoleBadge } from "../../../components/ui/badge";
import { Tabs } from "../../../components/ui/tabs";
import { EmptyState, LoadingBlock } from "../../../components/ui/feedback";
import { VoteCard } from "../../votes/components/VoteCard";
import { MembersTab } from "../components/MembersTab";
import { BulkMembersDialog } from "../components/BulkMembersDialog";
import { PlaceRequestsTab } from "../../place-requests/components/PlaceRequestsTab";
import { PlaceRequestDialog } from "../../place-requests/components/PlaceRequestDialog";
import { FormError, Input } from "../../../components/ui/form";

function getVoteYear(dateStr: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
  }).format(new Date(dateStr));
}

export function GroupPage() {
  const { groupId } = useParams<{ groupId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const group = useGroup(groupId);
  const votes = useGroupVotes(groupId);
  const placeRequests = usePlaceRequests(groupId);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [requestOpen, setRequestOpen] = useState(false);
  const [historySearch, setHistorySearch] = useState("");
  const [historyYear, setHistoryYear] = useState("all");
  const [historyPlace, setHistoryPlace] = useState("all");

  const tab = searchParams.get("tab") ?? "active";
  const role = group.data?.group.role;
  const isDisabled = Boolean(group.data?.group.isDisabled);
  const canManageVotes = (role === "admin" || role === "mod") && !isDisabled;
  const isGroupAdmin = role === "admin";

  const activeVotes = votes.data?.votes.filter((v) => v.status !== "closed") ?? [];
  const historyVotes = useMemo(
    () => votes.data?.votes.filter((v) => v.status === "closed") ?? [],
    [votes.data?.votes],
  );
  const historyYears = useMemo(() => {
    const years = new Set(
      historyVotes.map((v) => getVoteYear(v.orderDeadline ?? v.voteDeadline ?? v.createdAt)),
    );
    return [...years].sort((a, b) => b.localeCompare(a));
  }, [historyVotes]);
  const historyPlaces = useMemo(() => {
    const places = new Set(historyVotes.map((v) => v.storeName.trim()).filter(Boolean));
    return [...places].sort((a, b) => a.localeCompare(b));
  }, [historyVotes]);
  const filteredHistory = useMemo(() => {
    const query = historySearch.trim().toLowerCase();
    return historyVotes.filter((v) => {
      const year = getVoteYear(v.orderDeadline ?? v.voteDeadline ?? v.createdAt);
      if (historyYear !== "all" && year !== historyYear) return false;
      if (historyPlace !== "all" && v.storeName.trim() !== historyPlace) return false;
      if (!query) return true;
      return (
        v.storeName.toLowerCase().includes(query) ||
        v.options.some((o) => o.name.toLowerCase().includes(query))
      );
    });
  }, [historyVotes, historySearch, historyYear, historyPlace]);
  const hasHistoryFilter =
    historySearch.trim().length > 0 || historyYear !== "all" || historyPlace !== "all";
  const resetHistoryFilters = () => {
    setHistorySearch("");
    setHistoryYear("all");
    setHistoryPlace("all");
  };
  const pendingRequests =
    placeRequests.data?.requests.filter((r) => r.status === "pending").length ?? 0;

  if (!groupId) return null;

  return (
    <div className="space-y-5">
      <BackButton fallback="/" />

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
          <div className="space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={historySearch}
                  onChange={(event) => setHistorySearch(event.target.value)}
                  placeholder="Cari riwayat tempat dineout…"
                  className="pl-9 pr-8"
                  aria-label="Cari riwayat tempat dineout"
                />
                {historySearch ? (
                  <button
                    type="button"
                    onClick={() => setHistorySearch("")}
                    aria-label="Hapus pencarian"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </div>

              <div className="flex flex-wrap gap-2">
                <select
                  value={historyYear}
                  onChange={(event) => setHistoryYear(event.target.value)}
                  aria-label="Filter tahun"
                  className="h-9 rounded-md border border-input bg-card px-3 text-[13px] text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="all">Semua tahun</option>
                  {historyYears.map((year) => (
                    <option key={year} value={year}>
                      {year}
                    </option>
                  ))}
                </select>

                <select
                  value={historyPlace}
                  onChange={(event) => setHistoryPlace(event.target.value)}
                  aria-label="Filter tempat"
                  className="h-9 max-w-[200px] truncate rounded-md border border-input bg-card px-3 text-[13px] text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="all">Semua tempat</option>
                  {historyPlaces.map((place) => (
                    <option key={place} value={place}>
                      {place}
                    </option>
                  ))}
                </select>

                {hasHistoryFilter ? (
                  <Button type="button" variant="ghost" size="sm" onClick={resetHistoryFilters}>
                    Reset
                  </Button>
                ) : null}
              </div>
            </div>

            {hasHistoryFilter ? (
              <p className="text-2xs text-muted-foreground">
                Menampilkan <span className="nums">{filteredHistory.length}</span> dari{" "}
                <span className="nums">{historyVotes.length}</span> riwayat
              </p>
            ) : null}

            {filteredHistory.length === 0 ? (
              <EmptyState
                title="Riwayat tidak ditemukan"
                description="Coba ubah kata kunci pencarian atau filter tahun dan tempat."
                action={
                  <Button type="button" variant="outline" size="sm" onClick={resetHistoryFilters}>
                    Reset filter
                  </Button>
                }
              />
            ) : (
              <div className="grid gap-3">
                {filteredHistory.map((vote) => (
                  <VoteCard key={vote.id} vote={vote} />
                ))}
              </div>
            )}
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
