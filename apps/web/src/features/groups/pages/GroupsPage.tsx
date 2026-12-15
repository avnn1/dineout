import { useState } from "react";
import { ChevronRight, Plus, UserPlus, UsersRound } from "lucide-react";
import { Link } from "react-router-dom";
import { useGroups } from "../queries";
import { useAuth } from "../../auth/use-auth";
import { Button } from "../../../components/ui/button";
import { EmptyState, LoadingBlock } from "../../../components/ui/feedback";
import { FormError } from "../../../components/ui/form";
import { toast } from "../../../lib/store";
import { BulkMembersDialog } from "../components/BulkMembersDialog";
import { CreateGroupDialog } from "../components/CreateGroupDialog";

export function GroupsPage() {
  const { me } = useAuth();
  const groups = useGroups();
  const [createOpen, setCreateOpen] = useState(false);
  const [addUserOpen, setAddUserOpen] = useState(false);

  const isAdmin = me?.user.accountType === "admin";
  const firstName = me?.user.displayName.split(" ")[0];

  const handleAddUser = () => {
    if (!groups.data || groups.data.groups.length === 0) {
      toast("Buat dineout dulu", {
        description: "Klik New dineout sebelum menambah user.",
        variant: "error",
      });
      return;
    }
    setAddUserOpen(true);
  };

  return (
    <div className="space-y-6">
      <div className="t-enter flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-semibold tracking-[-0.025em]">
            {firstName ? `Halo, ${firstName}` : "Daftar dineout"}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Pilih grup buat lihat voting dan pesanan.
          </p>
        </div>
        {isAdmin ? (
          <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
            <Button variant="outline" size="sm" onClick={handleAddUser}>
              <UserPlus className="h-3.5 w-3.5" /> Add user
            </Button>
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="h-3.5 w-3.5" /> New dineout
            </Button>
          </div>
        ) : null}
      </div>

      {groups.isLoading ? <LoadingBlock label="Memuat grup" /> : null}

      {groups.isError ? (
        <FormError>Gagal memuat daftar grup. Coba refresh halaman.</FormError>
      ) : null}

      {groups.data && groups.data.groups.length === 0 ? (
        <EmptyState
          icon={<UsersRound className="h-6 w-6" />}
          title="Belum ada grup"
          description={
            isAdmin
              ? "Buat grup dulu, lalu tambah akun anggota. Anggota lama otomatis ikut ke grup baru."
              : "Kamu belum masuk grup mana pun. Hubungi admin."
          }
          action={
            isAdmin ? (
              <Button size="sm" onClick={() => setCreateOpen(true)}>
                <Plus className="h-3.5 w-3.5" /> New dineout
              </Button>
            ) : undefined
          }
        />
      ) : null}

      {groups.data && groups.data.groups.length > 0 ? (
        <div className="grid gap-2.5">
          {groups.data.groups.map((group) => (
            <Link
              key={group.id}
              to={`/groups/${group.id}`}
              className="t-card-link group flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-4"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <h2 className="truncate text-[15px] font-semibold tracking-tight">{group.name}</h2>
                  {group.role !== "member" ? (
                    <span className="shrink-0 rounded bg-primary-soft px-1.5 py-0.5 text-2xs font-semibold text-primary">
                      {group.role === "admin" ? "Admin" : "Mod"}
                    </span>
                  ) : null}
                  {group.isDisabled ? (
                    <span className="shrink-0 rounded bg-amber-500/10 px-1.5 py-0.5 text-2xs font-semibold text-amber-700">
                      Dinonaktifkan
                    </span>
                  ) : null}
                </div>
                <p className="mt-1 text-sm text-muted-foreground">
                  <span className="nums">{group.memberCount}</span> anggota
                  {group.activeVoteCount > 0
                    ? ` · ${group.activeVoteCount} voting aktif`
                    : " · belum ada voting aktif"}
                </p>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/70 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-foreground" />
            </Link>
          ))}
        </div>
      ) : null}

      <CreateGroupDialog open={createOpen} onClose={() => setCreateOpen(false)} />
      <BulkMembersDialog open={addUserOpen} onClose={() => setAddUserOpen(false)} />
    </div>
  );
}
