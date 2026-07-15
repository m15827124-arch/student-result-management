import * as XLSX from "xlsx";
import { AppError } from "../utils/AppError";
import { ParsedFilePreview } from "../types";

type CellValue = string | number | null;

const MAX_HEADER_ROWS = 6;

/**
 * Reads an uploaded workbook buffer and returns EVERY row as a dynamic
 * record keyed by the detected header, whatever that header turns out to be.
 *
 * Two things beyond a naive "first row = header" read are handled generically
 * (no school/file-specific logic anywhere below):
 *
 * 1. Multi-row / merged headers. Many real transcripts spread one subject
 *    across two physical columns (e.g. "Score" + "Grade") with the subject
 *    name merged across both, and a second label row underneath ("Score" /
 *    "Grade"). We detect the header block using the sheet's own merged-cell
 *    metadata and the first column's data type, then combine every header
 *    row for a column into one label (e.g. "Anatomy - Score", "Anatomy - Grade")
 *    instead of leaving the second column blank ("Column 4").
 *
 * 2. Real dates. Spreadsheet date cells (birth dates, etc.) are parsed into
 *    actual dates and normalized to an unambiguous "YYYY-MM-DD" string, so
 *    the same birth date is never stored as a raw serial number in one file
 *    and a locale-formatted string in another.
 */
export const parseWorkbookBuffer = (
  buffer: Buffer
): { columns: string[]; rows: Record<string, CellValue>[] } => {
  const workbook = XLSX.read(buffer, { type: "buffer", cellDates: true });

  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new AppError("The uploaded file does not contain any sheets", 400);
  }

  const sheet = workbook.Sheets[firstSheetName];

  const rawRows: unknown[][] = XLSX.utils.sheet_to_json(sheet, {
    header: 1,
    defval: null,
    raw: true,
  });

  if (rawRows.length === 0) {
    throw new AppError("The uploaded sheet is empty", 400);
  }

  const columnCount = rawRows.reduce((max, r) => Math.max(max, r.length), 0);
  const merges = sheet["!merges"] ?? [];

  // Fill in blanks created by horizontally-merged header cells using the
  // sheet's own merge metadata (never guessed - only real merges are filled).
  const dehydratedRows = fillMergedHeaderCells(rawRows, merges, columnCount);

  const headerRowCount = detectHeaderRowCount(dehydratedRows, columnCount);
  const headerRows = dehydratedRows.slice(0, headerRowCount);
  const dataRows = rawRows
    .slice(headerRowCount)
    .filter((r) => r.some((cell) => cell !== null && cell !== undefined && cell !== ""));

  const descriptiveHeaderRows = dropMetadataRows(headerRows, columnCount);
  const columns = buildColumnNames(descriptiveHeaderRows, columnCount);

  const rows = dataRows.map((r) => {
    const record: Record<string, CellValue> = {};
    columns.forEach((col, i) => {
      record[col] = normalizeCellValue(r[i]);
    });
    return record;
  });

  const cleaned = dropEmptyUnlabeledColumns(columns, rows);
  return { columns: cleaned.columns, rows: cleaned.rows };
};

// ---------- Header detection ----------

/**
 * A header block ends the moment the first column starts holding actual
 * numeric IDs (seat numbers, codes, etc.) - true for virtually every result
 * sheet. Falls back to a single header row if that pattern isn't found within
 * a small cap, so ordinary single-row-header files behave exactly as before.
 */
function detectHeaderRowCount(rows: unknown[][], columnCount: number): number {
  const cap = Math.min(MAX_HEADER_ROWS, rows.length - 1);
  for (let r = 0; r < cap; r++) {
    const next = rows[r + 1];
    const firstCell = next?.[0];
    if (isNumericLike(firstCell) && rowHasSomeContent(next, columnCount)) {
      return r + 1;
    }
  }
  return 1;
}

function rowHasSomeContent(row: unknown[] | undefined, columnCount: number): boolean {
  if (!row) return false;
  let filled = 0;
  for (let c = 0; c < columnCount; c++) {
    if (row[c] !== null && row[c] !== undefined && row[c] !== "") filled++;
  }
  return filled >= Math.max(1, Math.floor(columnCount * 0.2));
}

function isNumericLike(value: unknown): boolean {
  if (typeof value === "number") return true;
  if (typeof value === "string" && value.trim() !== "") return !isNaN(Number(value.trim()));
  return false;
}

/**
 * Some header blocks include a row that's mostly numbers (e.g. a "max mark
 * out of 100" row above the real "Score"/"Grade" labels). A row like that is
 * metadata, not a column label - even if one stray cell in it happens to be
 * text. Rows where most filled cells are numeric are dropped wholesale before
 * labels are combined, rather than filtering cell-by-cell, so a single
 * leftover text cell in an otherwise-numeric row doesn't leak into a label.
 */
function dropMetadataRows(headerRows: unknown[][], columnCount: number): unknown[][] {
  return headerRows.filter((row) => {
    let filled = 0;
    let numeric = 0;
    for (let c = 0; c < columnCount; c++) {
      const cell = row[c];
      if (cell === null || cell === undefined || cell === "") continue;
      filled++;
      if (isNumericLike(cell)) numeric++;
    }
    if (filled === 0) return false;
    return numeric / filled <= 0.6;
  });
}

// ---------- Merge handling ----------

interface MergeRange {
  s: { r: number; c: number };
  e: { r: number; c: number };
}

function fillMergedHeaderCells(rows: unknown[][], merges: MergeRange[], columnCount: number): unknown[][] {
  const filled = rows.map((row) => {
    const copy: unknown[] = [];
    for (let c = 0; c < columnCount; c++) copy[c] = row[c] ?? null;
    return copy;
  });

  for (const merge of merges) {
    // Only horizontal merges matter for header combination (a subject name
    // spanning its "score" + "grade" sub-columns on the same row).
    if (merge.s.r !== merge.e.r) continue;
    const row = filled[merge.s.r];
    if (!row) continue;
    const anchorValue = row[merge.s.c];
    for (let c = merge.s.c + 1; c <= merge.e.c; c++) {
      if (row[c] === null || row[c] === undefined || row[c] === "") {
        row[c] = anchorValue;
      }
    }
  }

  return filled;
}

// ---------- Column name construction ----------

function buildColumnNames(headerRows: unknown[][], columnCount: number): string[] {
  const names: string[] = [];

  for (let c = 0; c < columnCount; c++) {
    const parts: string[] = [];
    for (const row of headerRows) {
      const raw = row[c];
      if (raw === null || raw === undefined) continue;
      // Skip purely numeric header cells (e.g. a "max mark = 100" row) -
      // they're metadata, not a meaningful label.
      if (isNumericLike(raw)) continue;
      const text = String(raw).trim();
      if (text === "") continue;
      if (parts[parts.length - 1] !== text) parts.push(text);
    }
    names.push(parts.length > 0 ? parts.join(" - ") : `Column ${c + 1}`);
  }

  // Guard against duplicate headers by disambiguating them
  const seen = new Map<string, number>();
  return names.map((name) => {
    const count = seen.get(name) ?? 0;
    seen.set(name, count + 1);
    return count === 0 ? name : `${name} (${count + 1})`;
  });
}

// ---------- Cell value normalization ----------

function normalizeCellValue(value: unknown): CellValue {
  if (value === undefined || value === null || value === "") return null;
  if (value instanceof Date) return toIsoDateString(value);
  if (typeof value === "number" || typeof value === "string") return value;
  return String(value);
}

// SheetJS parses date-formatted cells (with cellDates:true) into JS Date
// objects anchored at UTC midnight - use the UTC getters to avoid an
// off-by-one shift from the server's local timezone.
function toIsoDateString(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

// Purely decorative trailing columns (no header text detected, so it fell
// back to "Column N") that hold no data in any row are formatting noise, not
// real data - dropping them doesn't violate "never remove columns/values"
// since there is nothing to preserve.
function dropEmptyUnlabeledColumns(
  columns: string[],
  rows: Record<string, CellValue>[]
): { columns: string[]; rows: Record<string, CellValue>[] } {
  const keep = columns.filter((col) => {
    const isFallbackName = /^Column \d+$/.test(col);
    if (!isFallbackName) return true;
    return rows.some((row) => row[col] !== null && row[col] !== undefined);
  });

  if (keep.length === columns.length) return { columns, rows };

  const trimmedRows = rows.map((row) => {
    const next: Record<string, CellValue> = {};
    for (const col of keep) next[col] = row[col];
    return next;
  });
  return { columns: keep, rows: trimmedRows };
}

export const buildPreview = (
  columns: string[],
  rows: Record<string, CellValue>[]
): ParsedFilePreview => ({
  columns,
  rows: rows.slice(0, 10),
  totalRows: rows.length,
});
