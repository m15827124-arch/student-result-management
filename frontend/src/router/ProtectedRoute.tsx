import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { FullPageSpinner } from "../components/ui";

export function ProtectedRoute() {
  const { admin, loading } = useAuth();

  if (loading) return <FullPageSpinner />;
  if (!admin) return <Navigate to="/admin/login" replace />;

  return <Outlet />;
}
