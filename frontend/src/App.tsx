import { Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./hooks/useAuth";
import { ProtectedRoute } from "./router/ProtectedRoute";

import LoginPage from "./features/auth/LoginPage";
import DashboardLayout from "./features/dashboard/DashboardLayout";
import ResultsListPage from "./features/dashboard/results/ResultsListPage";
import ResultDetailPage from "./features/dashboard/results/ResultDetailPage";
import AcademicYearsPage from "./features/dashboard/academicYears/AcademicYearsPage";
import DepartmentsPage from "./features/dashboard/departments/DepartmentsPage";

import StudentHomePage from "./features/student/StudentHomePage";
import StudentSearchPage from "./features/student/StudentSearchPage";

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        {/* Student-facing (public) */}
        <Route path="/" element={<StudentHomePage />} />
        <Route path="/result/:resultId" element={<StudentSearchPage />} />

        {/* Admin auth */}
        <Route path="/admin/login" element={<LoginPage />} />

        {/* Admin dashboard (protected) */}
        <Route element={<ProtectedRoute />}>
          <Route path="/admin" element={<DashboardLayout />}>
            <Route index element={<ResultsListPage />} />
            <Route path="results/:id" element={<ResultDetailPage />} />
            <Route path="academic-years" element={<AcademicYearsPage />} />
            <Route path="departments" element={<DepartmentsPage />} />
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AuthProvider>
  );
}
