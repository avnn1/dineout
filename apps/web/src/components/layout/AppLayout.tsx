import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { LogOut, UserRound, UsersRound } from "lucide-react";
import { useAuth } from "../../features/auth/use-auth";
import { PasswordPromptDialog } from "../../features/auth/components/PasswordPromptDialog";
import { BrandMark } from "./BrandMark";
import { Button } from "../ui/button";
import { cn, initials } from "../../lib/utils";

export function AppLayout() {
  const { me, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-40 border-b border-border bg-background/90 backdrop-blur">
        <div className="mx-auto flex h-14 w-full max-w-4xl items-center justify-between gap-3 px-4">
          <Link to="/" className="flex items-center gap-2">
            <BrandMark />
            <span className="text-[15px] font-semibold tracking-tight">DineOut</span>
          </Link>

          <div className="flex items-center gap-1">
            <Link to="/profile" aria-label="Profile" title={me?.user.displayName ?? "Profile"}>
              <Button variant="ghost" size="icon">
                {me ? (
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-muted text-2xs font-semibold text-foreground">
                    {initials(me.user.displayName)}
                  </span>
                ) : (
                  <UserRound className="h-4 w-4" />
                )}
              </Button>
            </Link>
            <Button variant="ghost" size="icon" onClick={handleLogout} aria-label="Sign out" title="Sign out">
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 pb-24 pt-5 sm:pb-10">
        <Outlet />
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 backdrop-blur sm:hidden">
        <div className="mx-auto grid max-w-md grid-cols-2">
          <BottomLink to="/" icon={<UsersRound className="h-4 w-4" />} label="Groups" />
          <BottomLink to="/profile" icon={<UserRound className="h-4 w-4" />} label="Profile" />
        </div>
      </nav>

      <PasswordPromptDialog open={Boolean(me?.user.mustPromptPasswordChange)} />
    </div>
  );
}

function BottomLink({ to, icon, label }: { to: string; icon: React.ReactNode; label: string }) {
  return (
    <NavLink
      to={to}
      end={to === "/"}
      className={({ isActive }) =>
        cn(
          "flex flex-col items-center gap-1 py-2.5 text-2xs font-medium",
          isActive ? "text-primary" : "text-muted-foreground",
        )
      }
    >
      {icon}
      {label}
    </NavLink>
  );
}
