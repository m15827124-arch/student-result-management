import { useCallback, useEffect, useState } from "react";
import { api, getErrorMessage } from "../lib/axios";
import { AcademicYear } from "../types";

export function useAcademicYears() {
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data } = await api.get<AcademicYear[]>("/academic-years?all=true");
      setYears(data);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const create = async (name: string) => {
    await api.post("/academic-years", { name });
    await refresh();
  };

  const update = async (id: string, updates: Partial<Pick<AcademicYear, "name" | "isHidden">>) => {
    await api.put(`/academic-years/${id}`, updates);
    await refresh();
  };

  const remove = async (id: string) => {
    await api.delete(`/academic-years/${id}`);
    await refresh();
  };

  return { years, loading, error, refresh, create, update, remove };
}
