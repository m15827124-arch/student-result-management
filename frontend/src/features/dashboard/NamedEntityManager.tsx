import { useState } from "react";
import { Button } from "../../components/ui/Button";
import { Input } from "../../components/ui/Input";
import { Card, Badge, Modal, Spinner } from "../../components/ui";
import { getErrorMessage } from "../../lib/axios";

interface NamedEntity {
  id: string;
  name: string;
  isHidden: boolean;
}

interface Props {
  title: string;
  description: string;
  entityLabel: string; // e.g. "Academic Year" - used in copy
  items: NamedEntity[];
  loading: boolean;
  onCreate: (name: string) => Promise<void>;
  onUpdate: (id: string, updates: Partial<Pick<NamedEntity, "name" | "isHidden">>) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

export function NamedEntityManager({
  title,
  description,
  entityLabel,
  items,
  loading,
  onCreate,
  onUpdate,
  onDelete,
}: Props) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<NamedEntity | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<NamedEntity | null>(null);

  const openCreate = () => {
    setEditing(null);
    setName("");
    setError(null);
    setModalOpen(true);
  };

  const openEdit = (item: NamedEntity) => {
    setEditing(item);
    setName(item.name);
    setError(null);
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!name.trim()) {
      setError("Name is required");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (editing) {
        await onUpdate(editing.id, { name });
      } else {
        await onCreate(name);
      }
      setModalOpen(false);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleToggleHidden = async (item: NamedEntity) => {
    await onUpdate(item.id, { isHidden: !item.isHidden });
  };

  const handleDeleteConfirmed = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await onDelete(deleteTarget.id);
      setDeleteTarget(null);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">{title}</h1>
          <p className="mt-1 text-sm text-slate-500">{description}</p>
        </div>
        <Button onClick={openCreate}>+ Add {entityLabel}</Button>
      </div>

      <Card>
        {loading ? (
          <div className="flex justify-center py-12">
            <Spinner />
          </div>
        ) : items.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">No {entityLabel.toLowerCase()}s yet.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-slate-500">
              <tr>
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((item) => (
                <tr key={item.id}>
                  <td className="px-4 py-3 font-medium text-slate-800">{item.name}</td>
                  <td className="px-4 py-3">
                    <Badge tone={item.isHidden ? "slate" : "green"}>
                      {item.isHidden ? "Hidden" : "Visible"}
                    </Badge>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-2">
                      <Button variant="secondary" onClick={() => handleToggleHidden(item)}>
                        {item.isHidden ? "Unhide" : "Hide"}
                      </Button>
                      <Button variant="secondary" onClick={() => openEdit(item)}>
                        Edit
                      </Button>
                      <Button variant="danger" onClick={() => setDeleteTarget(item)}>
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

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit ${entityLabel}` : `Add ${entityLabel}`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleSave} isLoading={busy}>
              Save
            </Button>
          </>
        }
      >
        <Input
          label={`${entityLabel} name`}
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={error ?? undefined}
          autoFocus
        />
      </Modal>

      <Modal
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        title={`Delete ${entityLabel}`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={handleDeleteConfirmed} isLoading={busy}>
              Delete
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          Are you sure you want to delete <strong>{deleteTarget?.name}</strong>? This cannot be undone.
        </p>
        {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
      </Modal>
    </div>
  );
}
