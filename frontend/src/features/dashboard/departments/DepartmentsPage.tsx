import { useDepartments } from "../../../hooks/useDepartments";
import { NamedEntityManager } from "../NamedEntityManager";

export default function DepartmentsPage() {
  const { departments, loading, create, update, remove } = useDepartments();

  return (
    <NamedEntityManager
      title="Departments"
      description="Manage the departments students can select when looking up results."
      entityLabel="Department"
      items={departments}
      loading={loading}
      onCreate={create}
      onUpdate={update}
      onDelete={remove}
    />
  );
}
