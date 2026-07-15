import { useState } from "react";
import { Modal } from "../../../components/ui";
import { Button } from "../../../components/ui/Button";
import { Select } from "../../../components/ui/Select";
import { api, getErrorMessage } from "../../../lib/axios";
import { AcademicYear, Department, FilePreview, ResultType, SearchFieldType } from "../../../types";

type Step = "setup" | "upload" | "mapping" | "done";

interface Props {
  open: boolean;
  onClose: () => void;
  onDone: () => void;
  years: AcademicYear[];
  departments: Department[];
}

export function CreateResultWizard({ open, onClose, onDone, years, departments }: Props) {
  const [step, setStep] = useState<Step>("setup");
  const [academicYearId, setAcademicYearId] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [resultType, setResultType] = useState<ResultType>("excel");
  const [resultId, setResultId] = useState<string | null>(null);

  const [excelFile, setExcelFile] = useState<File | null>(null);
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<FilePreview | null>(null);

  const [fieldCount, setFieldCount] = useState<1 | 2>(1);
  const [fieldOne, setFieldOne] = useState("");
  const [fieldOneType, setFieldOneType] = useState<SearchFieldType>("text");
  const [fieldTwo, setFieldTwo] = useState("");
  const [fieldTwoType, setFieldTwoType] = useState<SearchFieldType>("text");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reset = () => {
    setStep("setup");
    setAcademicYearId("");
    setDepartmentId("");
    setResultType("excel");
    setResultId(null);
    setExcelFile(null);
    setPdfFile(null);
    setPreview(null);
    setFieldCount(1);
    setFieldOne("");
    setFieldOneType("text");
    setFieldTwo("");
    setFieldTwoType("text");
    setError(null);
    setBusy(false);
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const handleCreateShell = async () => {
    if (!academicYearId || !departmentId) {
      setError("Please select an academic year and a department");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const { data } = await api.post("/results", { academicYearId, departmentId, resultType });
      setResultId(data.id);
      setStep("upload");
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handlePreview = async (file: File) => {
    setBusy(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const { data } = await api.post<FilePreview>("/results/excel/preview", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setPreview(data);
      setFieldOne(data.columns[0] ?? "");
      setFieldTwo(data.columns[1] ?? "");
      setStep("mapping");
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleExcelSelected = async (file: File | null) => {
    setExcelFile(file);
    if (file) await handlePreview(file);
  };

  const handleConfirmImport = async () => {
    if (!resultId) return;
    if (!fieldOne || (fieldCount === 2 && !fieldTwo)) {
      setError("Please choose the search field(s)");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const searchFields = JSON.stringify({
        fieldCount,
        fieldOne: { column: fieldOne, type: fieldOneType },
        ...(fieldCount === 2 ? { fieldTwo: { column: fieldTwo, type: fieldTwoType } } : {}),
      });

      if (resultType === "excel") {
        if (!excelFile) throw new Error("Excel file is required");
        const formData = new FormData();
        formData.append("file", excelFile);
        formData.append("searchFields", searchFields);
        await api.post(`/results/${resultId}/import-excel`, formData, {
          headers: { "Content-Type": "multipart/form-data" },
        });
      } else {
        if (!excelFile || !pdfFile) throw new Error("Both PDF and verification Excel files are required");
        const formData = new FormData();
        formData.append("pdf", pdfFile);
        formData.append("excel", excelFile);
        formData.append("searchFields", searchFields);
        await api.post(`/results/${resultId}/upload-pdf`, formData, {
          headers: { "Content-Type": "multipart/form-data" },
        });
      }
      setStep("done");
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={handleClose} title="Add Result">
      {step === "setup" && (
        <div className="flex flex-col gap-4">
          <Select
            label="Academic Year"
            placeholder="Select academic year"
            value={academicYearId}
            onChange={(e) => setAcademicYearId(e.target.value)}
            options={years.filter((y) => !y.isHidden).map((y) => ({ value: y.id, label: y.name }))}
          />
          <Select
            label="Department"
            placeholder="Select department"
            value={departmentId}
            onChange={(e) => setDepartmentId(e.target.value)}
            options={departments.filter((d) => !d.isHidden).map((d) => ({ value: d.id, label: d.name }))}
          />
          <Select
            label="Result Type"
            value={resultType}
            onChange={(e) => setResultType(e.target.value as ResultType)}
            options={[
              { value: "excel", label: "Excel Result" },
              { value: "pdf", label: "PDF Result" },
            ]}
          />
          {error && <p className="text-sm text-red-600">{error}</p>}
          <Button onClick={handleCreateShell} isLoading={busy} className="mt-2">
            Next
          </Button>
        </div>
      )}

      {step === "upload" && (
        <div className="flex flex-col gap-4">
          {resultType === "pdf" && (
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">PDF Result File</label>
              <input
                type="file"
                accept="application/pdf"
                onChange={(e) => setPdfFile(e.target.files?.[0] ?? null)}
                className="block w-full text-sm"
              />
            </div>
          )}
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              {resultType === "pdf" ? "Verification Excel File" : "Excel Result File"}
            </label>
            <input
              type="file"
              accept=".xlsx,.xls"
              onChange={(e) => handleExcelSelected(e.target.files?.[0] ?? null)}
              className="block w-full text-sm"
            />
          </div>
          {busy && <p className="text-sm text-slate-500">Reading file…</p>}
          {error && <p className="text-sm text-red-600">{error}</p>}
        </div>
      )}

      {step === "mapping" && preview && (
        <div className="flex flex-col gap-4">
          <div>
            <p className="mb-2 text-sm font-medium text-slate-700">
              Detected columns ({preview.columns.length}) · {preview.totalRows} rows found
            </p>
            <div className="max-h-40 overflow-auto rounded-lg border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500">
                  <tr>
                    {preview.columns.map((c) => (
                      <th key={c} className="whitespace-nowrap px-2 py-1.5 font-medium">
                        {c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {preview.rows.map((row, idx) => (
                    <tr key={idx}>
                      {preview.columns.map((c) => (
                        <td key={c} className="whitespace-nowrap px-2 py-1.5">
                          {row[c] ?? ""}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <Select
            label="Number of Search Fields"
            value={String(fieldCount)}
            onChange={(e) => setFieldCount(Number(e.target.value) as 1 | 2)}
            options={[
              { value: "1", label: "One Field" },
              { value: "2", label: "Two Fields" },
            ]}
          />
          <Select
            label="Search Field One"
            value={fieldOne}
            onChange={(e) => setFieldOne(e.target.value)}
            options={preview.columns.map((c) => ({ value: c, label: c }))}
          />
          <Select
            label="Search Field One Type"
            value={fieldOneType}
            onChange={(e) => setFieldOneType(e.target.value as SearchFieldType)}
            options={[
              { value: "text", label: "Text (exact match)" },
              { value: "date", label: "Date (day / month / year)" },
            ]}
          />
          {fieldCount === 2 && (
            <>
              <Select
                label="Search Field Two"
                value={fieldTwo}
                onChange={(e) => setFieldTwo(e.target.value)}
                options={preview.columns.map((c) => ({ value: c, label: c }))}
              />
              <Select
                label="Search Field Two Type"
                value={fieldTwoType}
                onChange={(e) => setFieldTwoType(e.target.value as SearchFieldType)}
                options={[
                  { value: "text", label: "Text (exact match)" },
                  { value: "date", label: "Date (day / month / year)" },
                ]}
              />
            </>
          )}

          {error && <p className="text-sm text-red-600">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setStep("upload")}>
              Back
            </Button>
            <Button onClick={handleConfirmImport} isLoading={busy}>
              Confirm &amp; Import
            </Button>
          </div>
        </div>
      )}

      {step === "done" && (
        <div className="flex flex-col items-center gap-4 py-4 text-center">
          <p className="text-lg font-medium text-emerald-600">Result created successfully</p>
          <p className="text-sm text-slate-500">
            It's currently a draft. Publish it from the results list once you're ready for students to see it.
          </p>
          <Button onClick={onDone}>Done</Button>
        </div>
      )}
    </Modal>
  );
}
