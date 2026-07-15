import { useCallback, useEffect, useState } from "react";
import { api, getErrorMessage } from "../lib/axios";
import { Department } from "../types";

export function useDepartments() {
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data } = await api.get<Department[]>("/departments?all=true");
      setDepartments(data);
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
    await api.post("/departments", { name });
    await refresh();
  };

  const update = async (id: string, updates: Partial<Pick<Department, "name" | "isHidden">>) => {
    await api.put(`/departments/${id}`, updates);
    await refresh();
  };

  const remove = async (id: string) => {
    await api.delete(`/departments/${id}`);
    await refresh();
  };

  return { departments, loading, error, refresh, create, update, remove };
}
