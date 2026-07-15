import multer from "multer";
import { AppError } from "../utils/AppError";

const EXCEL_MIME_TYPES = [
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
];
const PDF_MIME_TYPE = "application/pdf";

const maxExcelSize = Number(process.env.MAX_EXCEL_SIZE ?? 10 * 1024 * 1024);
const maxPdfSize = Number(process.env.MAX_PDF_SIZE ?? 20 * 1024 * 1024);

const storage = multer.memoryStorage();

export const uploadExcel = multer({
  storage,
  limits: { fileSize: maxExcelSize },
  fileFilter: (_req, file, cb) => {
    if (!EXCEL_MIME_TYPES.includes(file.mimetype)) {
      return cb(new AppError("Only .xlsx or .xls files are allowed", 400));
    }
    cb(null, true);
  },
});

export const uploadPdf = multer({
  storage,
  limits: { fileSize: maxPdfSize },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype !== PDF_MIME_TYPE) {
      return cb(new AppError("Only .pdf files are allowed", 400));
    }
    cb(null, true);
  },
});

// For the "Add Result" (PDF type) flow: one PDF + one verification Excel
export const uploadPdfWithExcel = multer({
  storage,
  limits: { fileSize: Math.max(maxExcelSize, maxPdfSize) },
  fileFilter: (_req, file, cb) => {
    if (file.fieldname === "pdf" && file.mimetype === PDF_MIME_TYPE) return cb(null, true);
    if (file.fieldname === "excel" && EXCEL_MIME_TYPES.includes(file.mimetype)) return cb(null, true);
    cb(new AppError("Invalid file type for field: " + file.fieldname, 400));
  },
}).fields([
  { name: "pdf", maxCount: 1 },
  { name: "excel", maxCount: 1 },
]);
