import admin, { db } from "../config/firebase";
import { AppError } from "../utils/AppError";
import {
  CloudinaryFileInfo,
  ResultDocument,
  ResultStatus,
  ResultType,
  SearchFieldMapping,
} from "../types";
import { deleteFile } from "./cloudinaryService";

const resultsCol = db.collection("results");

// Firestore's auto-generated document IDs have no relation to insertion
// order, so the original row order from the source file would otherwise be
// lost the moment students are stored. Every imported student gets this
// hidden field set to its row index, and all listing/pagination is ordered
// by it - never by document ID - so "Imported Data" always matches the
// Excel file's row order. It's never included in `columns`, so it's never
// shown to admins or students.
export const ROW_ORDER_FIELD = "__srms_row_order";

function omitRowOrderField(
  record: Record<string, string | number | null>
): Record<string, string | number | null> {
  const { [ROW_ORDER_FIELD]: _omitted, ...rest } = record as Record<string, unknown>;
  return rest as Record<string, string | number | null>;
}

export const listResults = async (): Promise<ResultDocument[]> => {
  const snap = await resultsCol.orderBy("createdAt", "desc").get();
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as ResultDocument));
};

export const getResultById = async (id: string): Promise<ResultDocument> => {
  const doc = await resultsCol.doc(id).get();
  if (!doc.exists) throw new AppError("Result not found", 404);
  return { id: doc.id, ...doc.data() } as ResultDocument;
};

export const createResultShell = async (input: {
  academicYearId: string;
  departmentId: string;
  resultType: ResultType;
}): Promise<ResultDocument> => {
  const now = new Date();
  const ref = await resultsCol.add({
    academicYearId: input.academicYearId,
    departmentId: input.departmentId,
    resultType: input.resultType,
    status: "draft" as ResultStatus,
    searchFields: null,
    columns: [],
    studentCount: 0,
    createdAt: now,
    updatedAt: now,
  });
  const doc = await ref.get();
  return { id: doc.id, ...doc.data() } as ResultDocument;
};

/**
 * Imports parsed Excel rows into the result's `students` subcollection.
 * Every column is stored dynamically - no fixed schema is ever assumed.
 * Uses batched writes (max 500 ops per Firestore batch).
 */
export const importStudents = async (
  resultId: string,
  columns: string[],
  rows: Record<string, string | number | null>[],
  searchFields: SearchFieldMapping
): Promise<number> => {
  const resultRef = resultsCol.doc(resultId);
  const studentsCol = resultRef.collection("students");

  // Clear any previously imported students (e.g. re-import scenario)
  const existing = await studentsCol.get();
  const deleteBatches: FirebaseFirestore.WriteBatch[] = [];
  let delBatch = db.batch();
  let delCount = 0;
  existing.docs.forEach((docSnap) => {
    delBatch.delete(docSnap.ref);
    delCount++;
    if (delCount === 450) {
      deleteBatches.push(delBatch);
      delBatch = db.batch();
      delCount = 0;
    }
  });
  if (delCount > 0) deleteBatches.push(delBatch);
  for (const b of deleteBatches) await b.commit();

  // Import in chunks of 450 to stay under Firestore's 500-op batch limit
  let batch = db.batch();
  let opCount = 0;
  for (let index = 0; index < rows.length; index++) {
    const docRef = studentsCol.doc();
    batch.set(docRef, { ...rows[index], [ROW_ORDER_FIELD]: index });
    opCount++;
    if (opCount === 450) {
      await batch.commit();
      batch = db.batch();
      opCount = 0;
    }
  }
  if (opCount > 0) await batch.commit();

  await resultRef.update({
    columns,
    searchFields,
    studentCount: rows.length,
    updatedAt: new Date(),
  });

  return rows.length;
};

export const attachPdfFile = async (
  resultId: string,
  pdfFile: CloudinaryFileInfo,
  verificationColumns: string[],
  searchFields: SearchFieldMapping
): Promise<void> => {
  await resultsCol.doc(resultId).update({
    pdfFile,
    verificationColumns,
    searchFields,
    columns: verificationColumns,
    updatedAt: new Date(),
  });
};

export const replacePdfFile = async (
  resultId: string,
  newPdfFile: CloudinaryFileInfo
): Promise<void> => {
  const result = await getResultById(resultId);
  if (result.pdfFile?.public_id) {
    await deleteFile(result.pdfFile.public_id);
  }
  await resultsCol.doc(resultId).update({ pdfFile: newPdfFile, updatedAt: new Date() });
};

export const updateResultStatus = async (
  resultId: string,
  status: ResultStatus
): Promise<ResultDocument> => {
  const ref = resultsCol.doc(resultId);
  const doc = await ref.get();
  if (!doc.exists) throw new AppError("Result not found", 404);
  await ref.update({ status, updatedAt: new Date() });
  const updated = await ref.get();
  return { id: updated.id, ...updated.data() } as ResultDocument;
};

export const deleteResult = async (resultId: string): Promise<void> => {
  const ref = resultsCol.doc(resultId);
  const doc = await ref.get();
  if (!doc.exists) throw new AppError("Result not found", 404);
  const data = doc.data() as ResultDocument;

  if (data.pdfFile?.public_id) {
    await deleteFile(data.pdfFile.public_id);
  }

  // Delete students subcollection in batches
  const studentsCol = ref.collection("students");
  const snap = await studentsCol.get();
  let batch = db.batch();
  let count = 0;
  for (const docSnap of snap.docs) {
    batch.delete(docSnap.ref);
    count++;
    if (count === 450) {
      await batch.commit();
      batch = db.batch();
      count = 0;
    }
  }
  if (count > 0) await batch.commit();

  await ref.delete();
};

export const previewImportedStudents = async (
  resultId: string,
  limit = 10
): Promise<Record<string, string | number | null>[]> => {
  const snap = await resultsCol
    .doc(resultId)
    .collection("students")
    .orderBy(ROW_ORDER_FIELD)
    .limit(limit)
    .get();
  return snap.docs.map((d) => omitRowOrderField(d.data() as Record<string, string | number | null>));
};

// ---------- Full, paginated student listing (admin "show all" view) ----------

export interface StudentsPage {
  students: Record<string, string | number | null>[];
  nextCursor: string | null;
}

/**
 * Returns a page of every imported student for a result, ordered exactly as
 * they appeared in the source file (via the row-order field written at
 * import time) - never by Firestore document ID, which has no relation to
 * insertion order. Cursor-based so it stays fast and cheap even for large
 * classes/cohorts, unlike an offset-based "page number" query.
 */
export const listStudentsPage = async (
  resultId: string,
  opts: { limit?: number; cursor?: string | null } = {}
): Promise<StudentsPage> => {
  const limit = Math.min(Math.max(opts.limit ?? 50, 1), 500);

  let query: FirebaseFirestore.Query = resultsCol
    .doc(resultId)
    .collection("students")
    .orderBy(ROW_ORDER_FIELD)
    .limit(limit);

  if (opts.cursor !== undefined && opts.cursor !== null && opts.cursor !== "") {
    const cursorValue = Number(opts.cursor);
    if (!Number.isNaN(cursorValue)) {
      query = query.startAfter(cursorValue);
    }
  }

  const snap = await query.get();
  const nextCursor =
    snap.docs.length === limit ? String(snap.docs[snap.docs.length - 1].get(ROW_ORDER_FIELD)) : null;
  const students = snap.docs.map((d) =>
    omitRowOrderField(d.data() as Record<string, string | number | null>)
  );

  return { students, nextCursor };
};

// ---------- Column management (rename / delete across every student) ----------

/**
 * Applies `apply` to every student document in the result, batching writes
 * in pages so results with thousands of students never exceed Firestore's
 * 500-operation-per-batch limit.
 */
async function forEachStudentBatch(
  studentsCol: FirebaseFirestore.CollectionReference,
  apply: (batch: FirebaseFirestore.WriteBatch, doc: FirebaseFirestore.QueryDocumentSnapshot) => void
): Promise<void> {
  const pageSize = 400;
  let lastId: string | undefined;

  for (;;) {
    let query: FirebaseFirestore.Query = studentsCol
      .orderBy(admin.firestore.FieldPath.documentId())
      .limit(pageSize);
    if (lastId) query = query.startAfter(lastId);

    const snap = await query.get();
    if (snap.empty) break;

    const batch = db.batch();
    snap.docs.forEach((docSnap) => apply(batch, docSnap));
    await batch.commit();

    lastId = snap.docs[snap.docs.length - 1].id;
    if (snap.docs.length < pageSize) break;
  }
}

export const renameColumn = async (
  resultId: string,
  oldName: string,
  newName: string
): Promise<ResultDocument> => {
  const trimmedNew = newName.trim();
  if (!trimmedNew) throw new AppError("New column name cannot be empty", 400);

  const result = await getResultById(resultId);
  if (!result.columns.includes(oldName)) {
    throw new AppError(`Column "${oldName}" does not exist on this result`, 404);
  }
  if (oldName !== trimmedNew && result.columns.includes(trimmedNew)) {
    throw new AppError(`Column "${trimmedNew}" already exists`, 409);
  }

  const studentsCol = resultsCol.doc(resultId).collection("students");
  await forEachStudentBatch(studentsCol, (batch, docSnap) => {
    const data = docSnap.data();
    if (Object.prototype.hasOwnProperty.call(data, oldName)) {
      batch.update(docSnap.ref, {
        [trimmedNew]: data[oldName],
        [oldName]: admin.firestore.FieldValue.delete(),
      });
    }
  });

  const columns = result.columns.map((c) => (c === oldName ? trimmedNew : c));
  const updates: Record<string, unknown> = { columns, updatedAt: new Date() };

  if (result.verificationColumns) {
    updates.verificationColumns = result.verificationColumns.map((c) => (c === oldName ? trimmedNew : c));
  }
  if (result.searchFields) {
    const searchFields: SearchFieldMapping = {
      ...result.searchFields,
      fieldOne:
        result.searchFields.fieldOne.column === oldName
          ? { ...result.searchFields.fieldOne, column: trimmedNew }
          : result.searchFields.fieldOne,
      fieldTwo: result.searchFields.fieldTwo
        ? result.searchFields.fieldTwo.column === oldName
          ? { ...result.searchFields.fieldTwo, column: trimmedNew }
          : result.searchFields.fieldTwo
        : undefined,
    };
    updates.searchFields = searchFields;
  }

  await resultsCol.doc(resultId).update(updates);
  return getResultById(resultId);
};

export const deleteColumn = async (resultId: string, columnName: string): Promise<ResultDocument> => {
  const result = await getResultById(resultId);
  if (!result.columns.includes(columnName)) {
    throw new AppError(`Column "${columnName}" does not exist on this result`, 404);
  }
  const usedAsSearchField =
    result.searchFields?.fieldOne.column === columnName || result.searchFields?.fieldTwo?.column === columnName;
  if (usedAsSearchField) {
    throw new AppError(
      "This column is used as a search field. Change the search field mapping before deleting it.",
      409
    );
  }

  const studentsCol = resultsCol.doc(resultId).collection("students");
  await forEachStudentBatch(studentsCol, (batch, docSnap) => {
    batch.update(docSnap.ref, { [columnName]: admin.firestore.FieldValue.delete() });
  });

  const columns = result.columns.filter((c) => c !== columnName);
  const updates: Record<string, unknown> = { columns, updatedAt: new Date() };
  if (result.verificationColumns) {
    updates.verificationColumns = result.verificationColumns.filter((c) => c !== columnName);
  }

  await resultsCol.doc(resultId).update(updates);
  return getResultById(resultId);
};
