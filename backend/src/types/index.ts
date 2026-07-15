// Central type definitions shared across services and routes.
// Nothing here is domain-specific to any single university - all
// structures are generic containers for admin-configured data.

export interface AcademicYear {
  id: string;
  name: string; // e.g. "2024/2025" - entirely admin-defined text
  isHidden: boolean;
  createdAt: FirebaseFirestore.Timestamp | Date;
  updatedAt?: FirebaseFirestore.Timestamp | Date;
}

export interface Department {
  id: string;
  name: string; // e.g. "Computer Science" - admin-defined text
  isHidden: boolean;
  createdAt: FirebaseFirestore.Timestamp | Date;
  updatedAt?: FirebaseFirestore.Timestamp | Date;
}

export type ResultType = "excel" | "pdf";
export type ResultStatus = "draft" | "published" | "hidden";

export type SearchFieldType = "text" | "date";

export interface SearchFieldConfig {
  column: string;
  // "date" fields are matched with calendar-aware normalization (day/month/
  // year) instead of raw string equality, and are rendered to students as
  // three separate inputs instead of one free-text field.
  type: SearchFieldType;
}

export interface SearchFieldMapping {
  // The number of fields the student must fill to search (1 or 2)
  fieldCount: 1 | 2;
  fieldOne: SearchFieldConfig;
  fieldTwo?: SearchFieldConfig;
}

export interface CloudinaryFileInfo {
  public_id: string;
  secure_url: string;
  bytes: number;
  original_filename: string;
  created_at: string;
}

export interface ResultDocument {
  id: string;
  academicYearId: string;
  departmentId: string;
  resultType: ResultType;
  status: ResultStatus;
  searchFields: SearchFieldMapping;
  columns: string[]; // all detected column headers, order preserved
  studentCount: number;
  // Only present for PDF results
  pdfFile?: CloudinaryFileInfo;
  // Verification excel is used only to validate search fields for PDF results
  // and is never stored permanently - only its column list is kept for reference
  verificationColumns?: string[];
  createdAt: FirebaseFirestore.Timestamp | Date;
  updatedAt?: FirebaseFirestore.Timestamp | Date;
}

// A student record is fully dynamic: every column from the source file
// becomes a key on this object. We intentionally keep it as a loose map.
export interface StudentRecord {
  id: string;
  data: Record<string, string | number | null>;
}

export interface ParsedFilePreview {
  columns: string[];
  rows: Record<string, string | number | null>[]; // first 10 rows only
  totalRows: number;
}

export interface ApiError {
  message: string;
  details?: unknown;
}
