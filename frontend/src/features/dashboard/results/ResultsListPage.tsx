import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useResults } from "../../../hooks/useResults";
import { useAcademicYears } from "../../../hooks/useAcademicYears";
import { useDepartments } from "../../../hooks/useDepartments";
import { Button } from "../../../components/ui/Button";
import { Card, Badge, Spinner } from "../../../components/ui";
import { ResultStatus } from "../../../types";
import { CreateResultWizard } from "./CreateResultWizard";

const statusTone: Record<ResultStatus, "green" | "yellow" | "slate"> = {
  published: "green",
  draft: "yellow",
  hidden: "slate",
};

export default function ResultsListPage() {
  const { results, loading, setStatus, remove, refresh } = useResults();
  const { years } = useAcademicYears();
  const { departments } = useDepartments();
  const [wizardOpen, setWizardOpen] = useState(false);

  const yearMap = useMemo(() => new Map(years.map((y) => [y.id, y.name])), [years]);
  const deptMap = useMemo(() => new Map(departments.map((d) => [d.id, d.name])), [departments]);

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Results</h1>
          <p className="mt-1 text-sm text-slate-500">Create and manage every result set students can search.</p>
        </div>
        <Button onClick={() => setWizardOpen(true)}>+ Add Result</Button>
      </div>

      <Card>
        {loading ? (
          <div className="flex justify-center py-12">
            <Spinner />
          </div>
        ) : results.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">No results yet. Click "Add Result" to create one.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-slate-500">
              <tr>
                <th className="px-4 py-3 font-medium">Academic Year</th>
                <th className="px-4 py-3 font-medium">Department</th>
                <th className="px-4 py-3 font-medium">Type</th>
                <th className="px-4 py-3 font-medium">Students</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {results.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-3">{yearMap.get(r.academicYearId) ?? "—"}</td>
                  <td className="px-4 py-3">{deptMap.get(r.departmentId) ?? "—"}</td>
                  <td className="px-4 py-3 uppercase text-xs font-semibold text-slate-500">{r.resultType}</td>
                  <td className="px-4 py-3">{r.studentCount}</td>
                  <td className="px-4 py-3">
                    <Badge tone={statusTone[r.status]}>{r.status}</Badge>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-2">
                      <Link to={`/admin/results/${r.id}`}>
                        <Button variant="secondary">Manage</Button>
                      </Link>
                      {r.status !== "published" && r.searchFields && (
                        <Button variant="secondary" onClick={() => setStatus(r.id, "published")}>
                          Publish
                        </Button>
                      )}
                      {r.status === "published" && (
                        <Button variant="secondary" onClick={() => setStatus(r.id, "hidden")}>
                          Hide
                        </Button>
                      )}
                      <Button variant="danger" onClick={() => remove(r.id)}>
                        Delete
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <CreateResultWizard
        open={wizardOpen}
        onClose={() => setWizardOpen(false)}
        onDone={() => {
          setWizardOpen(false);
          refresh();
        }}
        years={years}
        departments={departments}
      />
    </div>
  );
}
