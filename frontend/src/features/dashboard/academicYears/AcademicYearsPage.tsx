import { useAcademicYears } from "../../../hooks/useAcademicYears";
import { NamedEntityManager } from "../NamedEntityManager";

export default function AcademicYearsPage() {
  const { years, loading, create, update, remove } = useAcademicYears();

  return (
    <NamedEntityManager
      title="Academic Years"
      description="Manage the academic years students can select when looking up results."
      entityLabel="Academic Year"
      items={years}
      loading={loading}
      onCreate={create}
      onUpdate={update}
      onDelete={remove}
    />
  );
}
