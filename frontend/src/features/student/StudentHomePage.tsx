import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, getErrorMessage } from "../../lib/axios";
import { Select } from "../../components/ui/Select";
import { Button } from "../../components/ui/Button";
import { Card, Spinner } from "../../components/ui";
import { AcademicYear, Department, PublicResultSummary } from "../../types";

export default function StudentHomePage() {
  const navigate = useNavigate();
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [academicYearId, setAcademicYearId] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [results, setResults] = useState<PublicResultSummary[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const [{ data: y }, { data: d }] = await Promise.all([
          api.get<AcademicYear[]>("/academic-years"),
          api.get<Department[]>("/departments"),
        ]);
        setYears(y);
        setDepartments(d);
      } catch (err) {
        setError(getErrorMessage(err));
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const handleFind = async () => {
    if (!academicYearId || !departmentId) {
      setError("الرجاء اختيار العام الدراسي والقسم");
      return;
    }
    setSearching(true);
    setError(null);
    setResults(null);
    try {
      const { data } = await api.get<PublicResultSummary[]>("/public/results", {
        params: { academicYearId, departmentId },
      });
      setResults(data);
      if (data.length === 1) {
        navigate(`/result/${data[0].id}`);
      }
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSearching(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center" dir="rtl">
        <Spinner />
      </div>
    );
  }

  return (
    <div dir="rtl" className="min-h-screen bg-gradient-to-b from-brand-50 to-slate-50 px-4 py-10">
      <div className="mx-auto max-w-md">
        <h1 className="mb-1 text-center text-2xl font-bold text-slate-900">نتائج الطلاب</h1>
        <p className="mb-8 text-center text-sm text-slate-500">اختر العام الدراسي والقسم لعرض النتائج المتاحة</p>

        <Card className="p-6">
          <div className="flex flex-col gap-4">
            <Select
              label="العام الدراسي"
              placeholder="اختر العام الدراسي"
              value={academicYearId}
              onChange={(e) => setAcademicYearId(e.target.value)}
              options={years.map((y) => ({ value: y.id, label: y.name }))}
            />
            <Select
              label="القسم"
              placeholder="اختر القسم"
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              options={departments.map((d) => ({ value: d.id, label: d.name }))}
            />
            {error && <p className="text-sm text-red-600">{error}</p>}
            <Button onClick={handleFind} isLoading={searching} className="mt-2 w-full">
              عرض النتائج
            </Button>
          </div>
        </Card>

        {results && results.length === 0 && (
          <p className="mt-6 text-center text-sm text-slate-500">لا توجد نتائج متاحة لهذا الاختيار حالياً</p>
        )}

        {results && results.length > 1 && (
          <div className="mt-6 flex flex-col gap-3">
            {results.map((r) => (
              <button
                key={r.id}
                onClick={() => navigate(`/result/${r.id}`)}
                className="rounded-xl border border-slate-200 bg-white p-4 text-right shadow-sm transition hover:border-brand-300 hover:shadow"
              >
                <span className="text-sm font-medium text-slate-800">
                  {r.resultType === "pdf" ? "نتيجة PDF" : "نتيجة (اكسل)"}
                </span>
                <span className="mr-2 block text-xs text-slate-400">{r.studentCount} طالب</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
