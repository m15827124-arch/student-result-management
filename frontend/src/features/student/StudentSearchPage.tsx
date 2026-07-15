import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api, getErrorMessage } from "../../lib/axios";
import { Input } from "../../components/ui/Input";
import { Select } from "../../components/ui/Select";
import { Button } from "../../components/ui/Button";
import { Card, Spinner } from "../../components/ui";
import { PublicResultSummary, SearchFieldConfig, SearchResponse } from "../../types";

interface DateParts {
  day: string;
  month: string;
  year: string;
}

const emptyDateParts: DateParts = { day: "", month: "", year: "" };

const MONTHS = [
  "يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو",
  "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر",
];

export default function StudentSearchPage() {
  const { resultId } = useParams<{ resultId: string }>();
  const navigate = useNavigate();

  const [result, setResult] = useState<PublicResultSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [fieldOneText, setFieldOneText] = useState("");
  const [fieldOneDate, setFieldOneDate] = useState<DateParts>(emptyDateParts);
  const [fieldTwoText, setFieldTwoText] = useState("");
  const [fieldTwoDate, setFieldTwoDate] = useState<DateParts>(emptyDateParts);

  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [response, setResponse] = useState<SearchResponse | null>(null);

  useEffect(() => {
    if (!resultId) return;
    (async () => {
      try {
        const { data } = await api.get<PublicResultSummary>(`/public/results/${resultId}`);
        setResult(data);
      } catch (err) {
        setLoadError(getErrorMessage(err));
      } finally {
        setLoading(false);
      }
    })();
  }, [resultId]);

  const resolveValue = (config: SearchFieldConfig, text: string, date: DateParts): string | null => {
    if (config.type === "date") {
      if (!date.day || !date.month || !date.year) return null;
      return `${date.year}-${date.month.padStart(2, "0")}-${date.day.padStart(2, "0")}`;
    }
    return text.trim() ? text.trim() : null;
  };

  const handleSearch = async () => {
    if (!resultId || !result) return;

    const one = resolveValue(result.searchFields.fieldOne, fieldOneText, fieldOneDate);
    const two =
      result.searchFields.fieldCount === 2 && result.searchFields.fieldTwo
        ? resolveValue(result.searchFields.fieldTwo, fieldTwoText, fieldTwoDate)
        : undefined;

    if (!one || (result.searchFields.fieldCount === 2 && !two)) {
      setSearchError("الرجاء ملء جميع الحقول المطلوبة");
      return;
    }

    setSearching(true);
    setSearchError(null);
    setResponse(null);
    try {
      const { data } = await api.post<SearchResponse>("/public/search", {
        resultId,
        fieldOne: one,
        fieldTwo: two,
      });
      setResponse(data);
    } catch (err) {
      setSearchError(getErrorMessage(err));
    } finally {
      setSearching(false);
    }
  };

  if (loading) {
    return (
      <div dir="rtl" className="flex min-h-screen items-center justify-center">
        <Spinner />
      </div>
    );
  }

  if (loadError || !result) {
    return (
      <div dir="rtl" className="flex min-h-screen items-center justify-center px-4 text-center">
        <p className="text-sm text-red-600">{loadError ?? "هذه النتيجة غير متاحة"}</p>
      </div>
    );
  }

  return (
    <div dir="rtl" className="min-h-screen bg-gradient-to-b from-brand-50 to-slate-50 px-4 py-10">
      <div className="mx-auto max-w-md">
        <button onClick={() => navigate("/")} className="mb-4 text-sm text-brand-600 hover:underline">
          ← العودة
        </button>

        <Card className="p-6">
          <h1 className="mb-4 text-lg font-semibold text-slate-900">البحث عن النتيجة</h1>
          <div className="flex flex-col gap-4">
            <SearchFieldInput
              config={result.searchFields.fieldOne}
              textValue={fieldOneText}
              onTextChange={setFieldOneText}
              dateValue={fieldOneDate}
              onDateChange={setFieldOneDate}
              autoFocus
            />
            {result.searchFields.fieldCount === 2 && result.searchFields.fieldTwo && (
              <SearchFieldInput
                config={result.searchFields.fieldTwo}
                textValue={fieldTwoText}
                onTextChange={setFieldTwoText}
                dateValue={fieldTwoDate}
                onDateChange={setFieldTwoDate}
              />
            )}
            {searchError && <p className="text-sm text-red-600">{searchError}</p>}
            <Button onClick={handleSearch} isLoading={searching} className="w-full">
              بحث
            </Button>
          </div>
        </Card>

        {response && <ResultDisplay response={response} />}
      </div>
    </div>
  );
}

function SearchFieldInput({
  config,
  textValue,
  onTextChange,
  dateValue,
  onDateChange,
  autoFocus,
}: {
  config: SearchFieldConfig;
  textValue: string;
  onTextChange: (value: string) => void;
  dateValue: DateParts;
  onDateChange: (value: DateParts) => void;
  autoFocus?: boolean;
}) {
  if (config.type === "date") {
    const days = Array.from({ length: 31 }, (_, i) => String(i + 1));
    const years = Array.from({ length: 80 }, (_, i) => String(new Date().getFullYear() - i));

    return (
      <div className="flex flex-col gap-1">
        <label className="text-sm font-medium text-slate-700">{config.column}</label>
        <div className="grid grid-cols-3 gap-2">
          <Select
            placeholder="اليوم"
            value={dateValue.day}
            onChange={(e) => onDateChange({ ...dateValue, day: e.target.value })}
            options={days.map((d) => ({ value: d, label: d }))}
          />
          <Select
            placeholder="الشهر"
            value={dateValue.month}
            onChange={(e) => onDateChange({ ...dateValue, month: e.target.value })}
            options={MONTHS.map((m, i) => ({ value: String(i + 1), label: m }))}
          />
          <Select
            placeholder="السنة"
            value={dateValue.year}
            onChange={(e) => onDateChange({ ...dateValue, year: e.target.value })}
            options={years.map((y) => ({ value: y, label: y }))}
          />
        </div>
      </div>
    );
  }

  return (
    <Input
      label={config.column}
      value={textValue}
      onChange={(e) => onTextChange(e.target.value)}
      autoFocus={autoFocus}
    />
  );
}

function ResultDisplay({ response }: { response: SearchResponse }) {
  if (response.resultType === "pdf") {
    return (
      <Card className="mt-6 p-6 text-center">
        <p className="mb-1 text-sm text-slate-500">تم التحقق بنجاح</p>
        {response.columns.map((col) => (
          <p key={col} className="text-sm text-slate-700">
            <span className="font-medium">{col}:</span> {response.student[col] ?? "—"}
          </p>
        ))}
        <a href={response.pdfUrl} target="_blank" rel="noreferrer" className="mt-4 inline-block">
          <Button>عرض ملف النتيجة</Button>
        </a>
      </Card>
    );
  }

  return (
    <Card className="mt-6 overflow-hidden p-6">
      <p className="mb-3 text-sm font-medium text-slate-700">تم العثور على الطالب</p>
      <div className="flex flex-col divide-y divide-slate-100">
        {response.columns.map((col) => (
          <div key={col} className="flex justify-between py-2 text-sm">
            <span className="text-slate-500">{col}</span>
            <span className="font-medium text-slate-800">{response.student[col] ?? "—"}</span>
          </div>
        ))}
      </div>
    </Card>
  );
}
