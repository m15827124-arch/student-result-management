import { db } from "../config/firebase";
import { AppError } from "../utils/AppError";
import { ResultDocument, SearchFieldType } from "../types";
import { ROW_ORDER_FIELD } from "./resultService";

const resultsCol = db.collection("results");

function omitRowOrderField(
  record: Record<string, string | number | null>
): Record<string, string | number | null> {
  const { [ROW_ORDER_FIELD]: _omitted, ...rest } = record as Record<string, unknown>;
  return rest as Record<string, string | number | null>;
}

/**
 * Searches for a student inside a single, already-selected result's
 * students subcollection. Never scans across all students in the system -
 * always scoped by academicYear + department + result (enforced by the
 * caller having already selected a specific published result).
 */
export const searchStudentInResult = async (
  resultId: string,
  values: { fieldOne: string; fieldTwo?: string }
): Promise<Record<string, string | number | null> | null> => {
  const resultDoc = await resultsCol.doc(resultId).get();
  if (!resultDoc.exists) throw new AppError("Result not found", 404);

  const result = { id: resultDoc.id, ...resultDoc.data() } as ResultDocument;

  if (result.status !== "published") {
    throw new AppError("This result is not available", 403);
  }
  if (!result.searchFields) {
    throw new AppError("This result has not been configured for search yet", 400);
  }

  const { fieldOne, fieldTwo } = result.searchFields;

  let query: FirebaseFirestore.Query = resultsCol
    .doc(resultId)
    .collection("students")
    .where(fieldOne.column, "in", candidateValues(values.fieldOne, fieldOne.type));

  if (result.searchFields.fieldCount === 2 && fieldTwo) {
    if (!values.fieldTwo) {
      throw new AppError("Both search fields are required", 400);
    }
    // Firestore only allows one "in" clause per query, so the second
    // field is matched in-memory against the small result set instead.
    const snap = await query.limit(20).get();
    const candidates2 = candidateValues(values.fieldTwo, fieldTwo.type);
    const match = snap.docs.find((docSnap) => {
      const val = docSnap.data()[fieldTwo.column];
      return candidates2.some((c) => c === val);
    });
    return match ? omitRowOrderField(match.data() as Record<string, string | number | null>) : null;
  }

  const snap = await query.limit(1).get();
  if (snap.empty) return null;

  return omitRowOrderField(snap.docs[0].data() as Record<string, string | number | null>);
};

// Firestore stores whatever type xlsx produced (string or number) for text
// fields, and a normalized "YYYY-MM-DD" string for date fields. Student input
// always arrives as a string from a form, so text fields try both a direct
// string match and a numeric coercion, while date fields are parsed from
// whatever format the student typed into the same normalized ISO form.
const candidateValues = (value: string, type: SearchFieldType): (string | number)[] => {
  const trimmed = value.trim();

  if (type === "date") {
    const iso = normalizeDateInput(trimmed);
    return iso ? [iso] : [trimmed];
  }

  const candidates: (string | number)[] = [trimmed];
  // Avoid coercing things like "007" where leading zeros are significant
  if (trimmed !== "" && !isNaN(Number(trimmed)) && !/^0[0-9]/.test(trimmed)) {
    candidates.push(Number(trimmed));
  }
  return candidates;
};

/**
 * Accepts "YYYY-MM-DD" (what the frontend's day/month/year picker already
 * sends), plus common "DD/MM/YYYY" and "DD-MM-YYYY" variants for direct API
 * callers, and normalizes all of them to the same zero-padded ISO string used
 * when the source Excel file's date cells were imported.
 */
function normalizeDateInput(raw: string): string | null {
  const iso = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (iso) return `${iso[1]}-${pad(iso[2])}-${pad(iso[3])}`;

  const dmy = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) return `${dmy[3]}-${pad(dmy[1])}-${pad(dmy[2])}`;

  return null;
}

function pad(value: string): string {
  return value.padStart(2, "0");
}
