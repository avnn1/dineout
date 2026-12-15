import { useState } from "react";
import { Ban, KeyRound, Shield, ShieldOff, Trash2, UserCheck } from "lucide-react";
import type { MemberRow } from "@dineout/shared";
import { Button } from "../../../components/ui/button";
import { Badge, RoleBadge } from "../../../components/ui/badge";
import { Dialog } from "../../../components/ui/dialog";
import { Field, FormError, Input } from "../../../components/ui/form";
import {
  useMembers,
  useRemoveMember,
  useResetMemberPassword,
  useSetMemberRole,
  useSetMemberStatus,
} from "../queries";
import { errorMessage } from "../../../lib/api";
import { toast } from "../../../lib/store";
import { initials } from "../../../lib/utils";
import { LoadingBlock, EmptyState } from "../../../components/ui/feedback";

export function MembersTab({ groupId, canManage }: { groupId: string; canManage: boolean }) {
  const members = useMembers(groupId);
  const roleMutation = useSetMemberRole(groupId);
  const statusMutation = useSetMemberStatus(groupId);
  const passwordMutation = useResetMemberPassword(groupId);
  const removeMutation = useRemoveMember(groupId);
  const [resetTarget, setResetTarget] = useState<MemberRow | null>(null);
  const [removeTarget, setRemoveTarget] = useState<MemberRow | null>(null);
  const [removeAll, setRemoveAll] = useState(true);
  const [newPassword, setNewPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);

  if (members.isLoading) return <LoadingBlock label="Memuat anggota" />;

  if (!members.data || members.data.members.length === 0) {
    return <EmptyState title="Belum ada anggota" description="Klik tombol di atas untuk menambah anggota." />;
  }

  return (
    <div className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
      {members.data.members.map((member) => (
        <div key={member.userId} className="flex items-center gap-3 px-4 py-3">
          <span
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-2xs font-semibold ${
              member.isDisabled ? "opacity-55" : ""
            }`}
          >
            {initials(member.displayName)}
          </span>
          <div className={`min-w-0 flex-1 ${member.isDisabled ? "opacity-65" : ""}`}>
            <div className="flex flex-wrap items-center gap-1.5">
              <p className="truncate text-[13px] font-medium">{member.displayName}</p>
              <RoleBadge role={member.role} />
              {member.isDisabled ? <Badge variant="warning">Dinonaktifkan</Badge> : null}
            </div>
            <p className="mt-0.5 truncate text-2xs text-muted-foreground">
              {member.username ? `@${member.username}` : member.email ?? "akun admin"}
            </p>
          </div>

          {canManage && member.role !== "admin" ? (
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="icon"
                aria-label={member.isDisabled ? "Aktifkan kembali" : "Disable sementara"}
                title={member.isDisabled ? "Aktifkan kembali" : "Disable sementara"}
                disabled={statusMutation.isPending}
                onClick={() =>
                  statusMutation.mutate(
                    { userId: member.userId, isDisabled: !member.isDisabled },
                    {
                      onSuccess: () =>
                        toast(
                          member.isDisabled
                            ? `${member.displayName} diaktifkan kembali`
                            : `${member.displayName} dinonaktifkan sementara`,
                          { variant: "success" },
                        ),
                      onError: (err) => toast(errorMessage(err), { variant: "error" }),
                    },
                  )
                }
              >
                {member.isDisabled ? (
                  <UserCheck className="h-4 w-4 text-success" />
                ) : (
                  <Ban className="h-4 w-4 text-amber-700" />
                )}
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label={member.role === "mod" ? "Hapus mod" : "Jadikan mod"}
                title={member.role === "mod" ? "Hapus mod" : "Jadikan mod"}
                disabled={roleMutation.isPending}
                onClick={() =>
                  roleMutation.mutate(
                    { userId: member.userId, role: member.role === "mod" ? "member" : "mod" },
                    {
                      onSuccess: () =>
                        toast(member.role === "mod" ? "Role mod dicabut" : "Dijadikan mod", {
                          variant: "success",
                        }),
                      onError: (err) => toast(errorMessage(err), { variant: "error" }),
                    },
                  )
                }
              >
                {member.role === "mod" ? (
                  <ShieldOff className="h-4 w-4" />
                ) : (
                  <Shield className="h-4 w-4" />
                )}
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Reset password"
                title="Reset password"
                onClick={() => {
                  setResetTarget(member);
                  setNewPassword("");
                  setError(null);
                }}
              >
                <KeyRound className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="text-muted-foreground hover:text-destructive"
                aria-label="Hapus anggota"
                title="Hapus anggota"
                onClick={() => {
                  setRemoveTarget(member);
                  setRemoveAll(true);
                  setRemoveError(null);
                }}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ) : null}
        </div>
      ))}

      <Dialog
        open={Boolean(resetTarget)}
        onClose={() => setResetTarget(null)}
        title="Reset password"
        description={resetTarget ? `Atur password baru untuk ${resetTarget.displayName}.` : undefined}
      >
        <form
          className="space-y-3.5"
          onSubmit={(event) => {
            event.preventDefault();
            if (!resetTarget) return;
            setError(null);
            passwordMutation.mutate(
              { userId: resetTarget.userId, newPassword },
              {
                onSuccess: () => {
                  toast("Password direset", { variant: "success" });
                  setResetTarget(null);
                },
                onError: (err) => setError(errorMessage(err)),
              },
            );
          }}
        >
          <Field label="Password baru" hint="Min. 8 karakter">
            <Input
              type="text"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Password baru"
            />
          </Field>
          {newPassword.length > 0 && newPassword.length < 8 ? (
            <FormError>Password minimal 8 karakter</FormError>
          ) : (
            <FormError>{error}</FormError>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setResetTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={passwordMutation.isPending} disabled={newPassword.length < 8}>
              Save
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog
        open={Boolean(removeTarget)}
        onClose={() => setRemoveTarget(null)}
        title="Hapus anggota"
        description={
          removeTarget
            ? `Keluarkan ${removeTarget.displayName}${removeTarget.username ? ` (@${removeTarget.username})` : ""}?`
            : undefined
        }
      >
        <form
          className="space-y-3.5"
          onSubmit={(event) => {
            event.preventDefault();
            if (!removeTarget) return;
            setRemoveError(null);
            removeMutation.mutate(
              { userId: removeTarget.userId, scope: removeAll ? "all" : "group" },
              {
                onSuccess: () => {
                  toast(
                    removeAll ? "Dihapus dari semua grup" : "Dihapus dari grup ini",
                    { variant: "success" },
                  );
                  setRemoveTarget(null);
                },
                onError: (err) => setRemoveError(errorMessage(err)),
              },
            );
          }}
        >
          <label className="flex cursor-pointer items-start gap-2.5 rounded-md border border-border bg-muted/30 px-3 py-2.5 text-[13px]">
            <input
              type="checkbox"
              className="mt-0.5 h-4 w-4 accent-primary"
              checked={removeAll}
              onChange={(event) => setRemoveAll(event.target.checked)}
            />
            <span>
              <span className="font-medium text-foreground">Hapus dari semua grup saya</span>
              <span className="mt-0.5 block text-2xs text-muted-foreground">
                Tidak akan ikut lagi ke grup baru. Hapus centang kalau hanya untuk grup ini.
              </span>
            </span>
          </label>
          <FormError>{removeError}</FormError>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setRemoveTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" loading={removeMutation.isPending}>
              Remove
            </Button>
          </div>
        </form>
      </Dialog>

      <div className="flex items-center gap-2 bg-muted/40 px-4 py-2.5">
        <Badge variant="outline">Info</Badge>
        <p className="text-2xs text-muted-foreground">
          Mod bisa buat & ubah voting. Anggota yang di-disable sementara tidak bisa vote atau ikut pesan.
        </p>
      </div>
    </div>
  );
}
