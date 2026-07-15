import { useCallback, useEffect, useState } from "react";
import { api, getErrorMessage } from "../lib/axios";
import { ResultDocument, ResultStatus } from "../types";

export function useResults() {
  const [results, setResults] = useState<ResultDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data } = await api.get<ResultDocument[]>("/results");
      setResults(data);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const setStatus = async (id: string, status: ResultStatus) => {
    await api.put(`/results/${id}/status`, { status });
    await refresh();
  };

  const remove = async (id: string) => {
    await api.delete(`/results/${id}`);
    await refresh();
  };

  return { results, loading, error, refresh, setStatus, remove };
}
