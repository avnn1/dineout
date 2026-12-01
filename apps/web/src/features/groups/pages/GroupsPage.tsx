import { useState } from "react";
import { ChevronRight, Plus, UsersRound } from "lucide-react";
import { Link } from "react-router-dom";
import { useGroups } from "../queries";
import { useAuth } from "../../auth/use-auth";
import { Button } from "../../../components/ui/button";
import { EmptyState, LoadingBlock } from "../../../components/ui/feedback";
import { FormError } from "../../../components/ui/form";
import { CreateGroupDialog } from "../components/CreateGroupDialog";

export function GroupsPage() {
  const { me } = useAuth();
  const groups = useGroups();
  const [createOpen, setCreateOpen] = useState(false);

  const isAdmin = me?.user.accountType === "admin";
  const firstName = me?.user.displayName.split(" ")[0];

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold tracking-tight">
            {firstName ? `Hi, ${firstName}` : "Your dineouts"}
          </h1>
          <p className="mt-1 text-[13px] text-muted-foreground">
            Pick a dineout to see votes and orders.
          </p>
        </div>
        {isAdmin ? (
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="h-3.5 w-3.5" /> New dineout
          </Button>
        ) : null}
      </div>

      {groups.isLoading ? <LoadingBlock label="Loading dineouts" /> : null}

      {groups.isError ? (
        <FormError>Couldn’t load dineouts. Reload the page.</FormError>
      ) : null}

      {groups.data && groups.data.groups.length === 0 ? (
        <EmptyState
          icon={<UsersRound className="h-6 w-6" />}
          title="No dineouts yet"
          description={
            isAdmin
              ? "Create your first dineout, then add member accounts once — they’ll carry over to new dineouts."
              : "You aren’t in a dineout yet. Ask your admin."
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
        <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
          {groups.data.groups.map((group) => (
            <Link
              key={group.id}
              to={`/groups/${group.id}`}
              className="group flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-muted/50"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <h2 className="truncate text-[15px] font-medium tracking-tight">{group.name}</h2>
                  {group.role !== "member" ? (
                    <span className="shrink-0 text-2xs font-semibold uppercase tracking-wide text-primary">
                      {group.role === "admin" ? "Admin" : "Mod"}
                    </span>
                  ) : null}
                </div>
                <p className="mt-0.5 text-[13px] text-muted-foreground">
                  {group.memberCount} {group.memberCount === 1 ? "member" : "members"}
                  {group.activeVoteCount > 0
                    ? ` · ${group.activeVoteCount} active ${group.activeVoteCount === 1 ? "vote" : "votes"}`
                    : " · no active votes"}
                </p>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/60 transition-colors group-hover:text-foreground" />
            </Link>
          ))}
        </div>
      ) : null}

      <CreateGroupDialog open={createOpen} onClose={() => setCreateOpen(false)} />
    </div>
  );
}
