import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { useAuth } from "./features/auth/use-auth";
import { AppLayout } from "./components/layout/AppLayout";
import { BrandMark } from "./components/layout/BrandMark";
import { BackButton } from "./components/ui/back-button";
import { LoginPage } from "./features/auth/pages/LoginPage";
import { GroupsPage } from "./features/groups/pages/GroupsPage";
import { GroupPage } from "./features/groups/pages/GroupPage";
import { VoteFormPage } from "./features/votes/pages/VoteFormPage";
import { VoteDetailPage } from "./features/votes/pages/VoteDetailPage";
import { PrintOrdersPage } from "./features/votes/pages/PrintOrdersPage";
import { SummaryPage } from "./features/summaries/pages/SummaryPage";
import { BillPage } from "./features/bills/pages/BillPage";
import { ProfilePage } from "./features/profile/pages/ProfilePage";

function Splash() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4">
      <BrandMark className="h-12 w-12" />
      <p className="text-[13px] text-muted-foreground">Memuat…</p>
    </div>
  );
}

function ProtectedLayout() {
  const { me, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) return <Splash />;
  if (!me) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return <AppLayout />;
}

function NotFound() {
  return (
    <div className="flex min-h-[60dvh] flex-col items-center justify-center text-center">
      <p className="text-2xs uppercase tracking-[0.18em] text-muted-foreground">404</p>
      <h1 className="mt-2 text-xl font-semibold tracking-tight">Halaman tidak ditemukan</h1>
      <p className="mt-1 text-[13px] text-muted-foreground">
        Link yang dibuka tidak tersedia.
      </p>
      <div className="mt-4">
        <BackButton fallback="/" />
      </div>
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<ProtectedLayout />}>
        <Route index element={<GroupsPage />} />
        <Route path="groups/:groupId" element={<GroupPage />} />
        <Route path="groups/:groupId/votes/new" element={<VoteFormPage />} />
        <Route path="votes/:voteId" element={<VoteDetailPage />} />
        <Route path="votes/:voteId/edit" element={<VoteFormPage />} />
        <Route path="votes/:voteId/print" element={<PrintOrdersPage />} />
        <Route path="votes/:voteId/summary" element={<SummaryPage />} />
        <Route path="summaries/:summaryId/bill" element={<BillPage />} />
        <Route path="bills/:billId" element={<BillPage />} />
        <Route path="profile" element={<ProfilePage />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
