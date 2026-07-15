import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api, getErrorMessage } from "../../../lib/axios";
import { useAcademicYears } from "../../../hooks/useAcademicYears";
import { useDepartments } from "../../../hooks/useDepartments";
import { Button } from "../../../components/ui/Button";
import { Card, Badge, Modal, Spinner } from "../../../components/ui";
import { Input } from "../../../components/ui/Input";
import { ResultDocument, ResultStatus, StudentData, StudentsPage } from "../../../types";

const statusTone: Record<ResultStatus, "green" | "yellow" | "slate"> = {
  published: "green",
  draft: "yellow",
  hidden: "slate",
};

const PAGE_SIZE = 50;

export default function ResultDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { years } = useAcademicYears();
  const { departments } = useDepartments();

  const [result, setResult] = useState<ResultDocument | null>(null);
  const [students, setStudents] = useState<StudentData[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [renamingColumn, setRenamingColumn] = useState<string | null>(null);
  const [newColumnName, setNewColumnName] = useState("");
  const [deletingColumn, setDeletingColumn] = useState<string | null>(null);
  const [columnActionError, setColumnActionError] = useState<string | null>(null);

  const loadResult = async () => {
    if (!id) return null;
    const { data } = await api.get<ResultDocument>(`/results/${id}`);
    setResult(data);
    return data;
  };

  const loadFirstPage = async () => {
    if (!id) return;
    const { data } = await api.get<StudentsPage>(`/results/${id}/students`, {
      params: { limit: PAGE_SIZE },
    });
    setStudents(data.students);
    setNextCursor(data.nextCursor);
  };

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    try {
      await Promise.all([loadResult(), loadFirstPage()]);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const handleLoadMore = async () => {
    if (!id || !nextCursor) return;
    setLoadingMore(true);
    try {
      const { data } = await api.get<StudentsPage>(`/results/${id}/students`, {
        params: { limit: PAGE_SIZE, cursor: nextCursor },
      });
      setStudents((prev) => [...prev, ...data.students]);
      setNextCursor(data.nextCursor);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoadingMore(false);
    }
  };

  const setStatus = async (status: ResultStatus) => {
    if (!id) return;
    setBusy(true);
    try {
      await api.put(`/results/${id}/status`, { status });
      await loadResult();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!id) return;
    if (!confirm("Delete this result and all imported students? This cannot be undone.")) return;
    await api.delete(`/results/${id}`);
    navigate("/admin");
  };

  const handleReplacePdf = async (file: File | null) => {
    if (!id || !file) return;
    setBusy(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append("pdf", file);
      await api.put(`/results/${id}/replace-pdf`, formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      await loadResult();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleReplaceExcel = async (file: File | null) => {
    if (!id || !file || !result?.searchFields) return;
    setBusy(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("searchFields", JSON.stringify(result.searchFields));
      await api.put(`/results/${id}/replace-excel`, formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      await loadAll();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const openRenameModal = (column: string) => {
    setRenamingColumn(column);
    setNewColumnName(column);
    setColumnActionError(null);
  };

  const handleConfirmRename = async () => {
    if (!id || !renamingColumn) return;
    const trimmed = newColumnName.trim();
    if (!trimmed) {
      setColumnActionError("الاسم الجديد مطلوب");
      return;
    }
    setBusy(true);
    setColumnActionError(null);
    try {
      await api.put(`/results/${id}/columns/rename`, {
        oldName: renamingColumn,
        newName: trimmed,
      });
      setRenamingColumn(null);
      await Promise.all([loadResult(), loadFirstPage()]);
    } catch (err) {
      setColumnActionError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!id || !deletingColumn) return;
    setBusy(true);
    setColumnActionError(null);
    try {
      await api.post(`/results/${id}/columns/delete`, { column: deletingColumn });
      setDeletingColumn(null);
      await Promise.all([loadResult(), loadFirstPage()]);
    } catch (err) {
      setColumnActionError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <Spinner />
      </div>
    );
  }

  if (!result) {
    return <p className="text-sm text-red-600">{error ?? "Result not found"}</p>;
  }

  const yearName = years.find((y) => y.id === result.academicYearId)?.name ?? "—";
  const deptName = departments.find((d) => d.id === result.departmentId)?.name ?? "—";

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div>
          <button onClick={() => navigate("/admin")} className="mb-2 text-sm text-brand-600 hover:underline">
            ← Back to Results
          </button>
          <h1 className="text-xl font-semibold text-slate-900">
            {yearName} · {deptName}
          </h1>
          <div className="mt-2 flex items-center gap-2">
            <Badge tone={statusTone[result.status]}>{result.status}</Badge>
            <span className="text-xs uppercase text-slate-500">{result.resultType} result</span>
            <span className="text-xs text-slate-500">{result.studentCount} students</span>
          </div>
        </div>
        <div className="flex gap-2">
          {result.status !== "published" && (
            <Button onClick={() => setStatus("published")} isLoading={busy}>
              Publish
            </Button>
          )}
          {result.status !== "draft" && (
            <Button variant="secondary" onClick={() => setStatus("draft")} isLoading={busy}>
              Set Draft
            </Button>
          )}
          {result.status !== "hidden" && (
            <Button variant="secondary" onClick={() => setStatus("hidden")} isLoading={busy}>
              Hide
            </Button>
          )}
          <Button variant="danger" onClick={handleDelete}>
            Delete
          </Button>
        </div>
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      {result.resultType === "pdf" && (
        <Card className="p-6">
          <h2 className="mb-3 text-sm font-semibold text-slate-800">PDF File</h2>
          {result.pdfFile && (
            <a
              href={result.pdfFile.secure_url}
              target="_blank"
              rel="noreferrer"
              className="mb-3 block text-sm text-brand-600 hover:underline"
            >
              View current PDF ({result.pdfFile.original_filename})
            </a>
          )}
          <label className="mb-1 block text-sm font-medium text-slate-700">Replace PDF</label>
          <input
            type="file"
            accept="application/pdf"
            onChange={(e) => handleReplacePdf(e.target.files?.[0] ?? null)}
            className="block w-full text-sm"
          />
        </Card>
      )}

      <Card className="p-6">
        <h2 className="mb-3 text-sm font-semibold text-slate-800">
          Replace {result.resultType === "pdf" ? "Verification " : ""}Excel Data
        </h2>
        <p className="mb-2 text-xs text-slate-500">
          Uploading a new file will replace all currently imported students using the same column mapping.
        </p>
        <input
          type="file"
          accept=".xlsx,.xls"
          onChange={(e) => handleReplaceExcel(e.target.files?.[0] ?? null)}
          className="block w-full text-sm"
        />
      </Card>

      <Card className="p-6">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-800">
            Imported Data ({result.columns.length} columns · {students.length} of {result.studentCount} loaded)
          </h2>
        </div>
        <p className="mb-3 text-xs text-slate-500">
          Hover a column header to rename or delete it. Deleting a column removes it from every imported student.
        </p>
        {students.length === 0 ? (
          <p className="text-sm text-slate-500">No students imported yet.</p>
        ) : (
          <>
            <div className="overflow-auto rounded-lg border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500">
                  <tr>
                    {result.columns.map((c) => (
                      <th key={c} className="group whitespace-nowrap px-2 py-1.5 font-medium">
                        <div className="flex items-center gap-1.5">
                          <span>{c}</span>
                          <span className="hidden gap-1 group-hover:flex">
                            <button
                              type="button"
                              title="Rename column"
                              onClick={() => openRenameModal(c)}
                              className="text-slate-400 hover:text-brand-600"
                            >
                              ✎
                            </button>
                            <button
                              type="button"
                              title="Delete column"
                              onClick={() => {
                                setDeletingColumn(c);
                                setColumnActionError(null);
                              }}
                              className="text-slate-400 hover:text-red-600"
                            >
                              ✕
                            </button>
                          </span>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {students.map((row, idx) => (
                    <tr key={idx}>
                      {result.columns.map((c) => (
                        <td key={c} className="whitespace-nowrap px-2 py-1.5">
                          {row[c] ?? ""}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {nextCursor && (
              <div className="mt-4 flex justify-center">
                <Button variant="secondary" onClick={handleLoadMore} isLoading={loadingMore}>
                  Load More
                </Button>
              </div>
            )}
          </>
        )}
      </Card>

      <Modal
        open={!!renamingColumn}
        onClose={() => setRenamingColumn(null)}
        title="Rename Column"
        footer={
          <>
            <Button variant="secondary" onClick={() => setRenamingColumn(null)}>
              Cancel
            </Button>
            <Button onClick={handleConfirmRename} isLoading={busy}>
              Save
            </Button>
          </>
        }
      >
        <Input
          label="Column name"
          value={newColumnName}
          onChange={(e) => setNewColumnName(e.target.value)}
          error={columnActionError ?? undefined}
          autoFocus
        />
      </Modal>

      <Modal
        open={!!deletingColumn}
        onClose={() => setDeletingColumn(null)}
        title="Delete Column"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeletingColumn(null)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={handleConfirmDelete} isLoading={busy}>
              Delete
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          Are you sure you want to delete the column <strong>{deletingColumn}</strong>? This removes it from every
          imported student and cannot be undone.
        </p>
        {columnActionError && <p className="mt-2 text-sm text-red-600">{columnActionError}</p>}
      </Modal>
    </div>
  );
}
