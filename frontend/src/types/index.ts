export interface AcademicYear {
  id: string;
  name: string;
  isHidden: boolean;
}

export interface Department {
  id: string;
  name: string;
  isHidden: boolean;
}

export type ResultType = "excel" | "pdf";
export type ResultStatus = "draft" | "published" | "hidden";

export type SearchFieldType = "text" | "date";

export interface SearchFieldConfig {
  column: string;
  type: SearchFieldType;
}

export interface SearchFieldMapping {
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
  searchFields: SearchFieldMapping | null;
  columns: string[];
  studentCount: number;
  pdfFile?: CloudinaryFileInfo;
  verificationColumns?: string[];
  createdAt: string;
  updatedAt?: string;
}

export interface FilePreview {
  columns: string[];
  rows: Record<string, string | number | null>[];
  totalRows: number;
}

export interface PublicResultSummary {
  id: string;
  resultType: ResultType;
  searchFields: SearchFieldMapping;
  studentCount: number;
}

export type StudentData = Record<string, string | number | null>;

export interface StudentsPage {
  students: StudentData[];
  nextCursor: string | null;
}

export interface SearchResponseExcel {
  resultType: "excel";
  student: StudentData;
  columns: string[];
}

export interface SearchResponsePdf {
  resultType: "pdf";
  student: StudentData;
  columns: string[];
  pdfUrl: string;
}

export type SearchResponse = SearchResponseExcel | SearchResponsePdf;
