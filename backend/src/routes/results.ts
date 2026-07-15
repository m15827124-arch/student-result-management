import { Router } from "express";
import { body, param } from "express-validator";
import { asyncHandler } from "../utils/asyncHandler";
import { requireAdminAuth } from "../middleware/auth";
import { validateRequest } from "../middleware/validateRequest";
import { uploadExcel, uploadPdf, uploadPdfWithExcel } from "../middleware/upload";
import { AppError } from "../utils/AppError";
import { buildPreview, parseWorkbookBuffer } from "../services/excelService";
import { uploadPdfBuffer } from "../services/cloudinaryService";
import * as resultService from "../services/resultService";
import { SearchFieldMapping } from "../types";

const router = Router();

router.use(requireAdminAuth);

/**
 * Multipart filenames are sometimes handed to Node as raw Latin-1 bytes even
 * when the browser sent UTF-8 (e.g. Arabic filenames), producing mojibake
 * like "ÙÙØ´ÙÙ-ØÙØØ¹ÙÙ.pdf". Re-decoding those bytes as UTF-8 restores the
 * original text; ASCII-only filenames pass through unchanged either way.
 */
function fixFilenameEncoding(name: string): string {
  try {
    const restored = Buffer.from(name, "latin1").toString("utf8");
    return restored.includes("\uFFFD") ? name : restored;
  } catch {
    return name;
  }
}

// ---- Excel preview (no data is persisted here) ----
router.post(
  "/excel/preview",
  uploadExcel.single("file"),
  asyncHandler(async (req, res) => {
    if (!req.file) throw new AppError("No file uploaded", 400);
    const { columns, rows } = parseWorkbookBuffer(req.file.buffer);
    res.json(buildPreview(columns, rows));
  })
);

// ---- List / detail ----
router.get(
  "/",
  asyncHandler(async (_req, res) => {
    res.json(await resultService.listResults());
  })
);

router.get(
  "/:id",
  param("id").isString().notEmpty(),
  validateRequest,
  asyncHandler(async (req, res) => {
    res.json(await resultService.getResultById(req.params.id));
  })
);

router.get(
  "/:id/preview",
  param("id").isString().notEmpty(),
  validateRequest,
  asyncHandler(async (req, res) => {
    res.json(await resultService.previewImportedStudents(req.params.id));
  })
);

// Full, paginated student listing - lets the admin browse every imported
// student (not just the first 10) without loading the whole dataset at once.
router.get(
  "/:id/students",
  param("id").isString().notEmpty(),
  validateRequest,
  asyncHandler(async (req, res) => {
    const limit = req.query.limit ? Number(req.query.limit) : undefined;
    const cursor = typeof req.query.cursor === "string" ? req.query.cursor : null;
    const page = await resultService.listStudentsPage(req.params.id, { limit, cursor });
    res.json(page);
  })
);

// ---- Create shell (academic year + department + result type) ----
router.post(
  "/",
  body("academicYearId").isString().notEmpty(),
  body("departmentId").isString().notEmpty(),
  body("resultType").isIn(["excel", "pdf"]),
  validateRequest,
  asyncHandler(async (req, res) => {
    const created = await resultService.createResultShell(req.body);
    res.status(201).json(created);
  })
);

const parseSearchFields = (raw: unknown): SearchFieldMapping => {
  const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
  if (!parsed || (parsed.fieldCount !== 1 && parsed.fieldCount !== 2)) {
    throw new AppError("Invalid search field mapping", 400);
  }
  validateFieldConfig(parsed.fieldOne, "fieldOne");
  if (parsed.fieldCount === 2) {
    validateFieldConfig(parsed.fieldTwo, "fieldTwo");
  }
  return parsed as SearchFieldMapping;
};

function validateFieldConfig(value: unknown, name: string): void {
  const config = value as { column?: unknown; type?: unknown } | undefined;
  if (!config || typeof config.column !== "string" || config.column.trim() === "") {
    throw new AppError(`${name}.column is required`, 400);
  }
  if (config.type !== "text" && config.type !== "date") {
    throw new AppError(`${name}.type must be "text" or "date"`, 400);
  }
}

// ---- Excel result: import students ----
router.post(
  "/:id/import-excel",
  param("id").isString().notEmpty(),
  uploadExcel.single("file"),
  asyncHandler(async (req, res) => {
    if (!req.file) throw new AppError("No file uploaded", 400);
    const searchFields = parseSearchFields(req.body.searchFields);
    const { columns, rows } = parseWorkbookBuffer(req.file.buffer);

    validateMappedColumns(columns, searchFields);

    const count = await resultService.importStudents(req.params.id, columns, rows, searchFields);
    res.json({ studentCount: count, columns });
  })
);

// ---- PDF result: upload PDF + verification excel together ----
router.post(
  "/:id/upload-pdf",
  param("id").isString().notEmpty(),
  uploadPdfWithExcel,
  asyncHandler(async (req, res) => {
    const files = req.files as { pdf?: Express.Multer.File[]; excel?: Express.Multer.File[] } | undefined;
    const pdfFile = files?.pdf?.[0];
    const excelFile = files?.excel?.[0];
    if (!pdfFile || !excelFile) {
      throw new AppError("Both a PDF file and a verification Excel file are required", 400);
    }
    const searchFields = parseSearchFields(req.body.searchFields);
    const { columns, rows } = parseWorkbookBuffer(excelFile.buffer);
    validateMappedColumns(columns, searchFields);

    const cloudinaryInfo = await uploadPdfBuffer(pdfFile.buffer, fixFilenameEncoding(pdfFile.originalname));
    await resultService.attachPdfFile(req.params.id, cloudinaryInfo, columns, searchFields);

    // Store verification rows in the same students subcollection pattern so
    // the search service can reuse identical lookup logic for both types.
    await resultService.importStudents(req.params.id, columns, rows, searchFields);

    res.json({ pdfFile: cloudinaryInfo, columns });
  })
);

// Dedicated single-file PDF replace endpoint (kept separate from the combined
// upload-pdf flow above since replacing doesn't require a new verification file).
router.put(
  "/:id/replace-pdf",
  param("id").isString().notEmpty(),
  uploadPdf.single("pdf"),
  asyncHandler(async (req, res) => {
    if (!req.file) throw new AppError("No PDF file uploaded", 400);
    const cloudinaryInfo = await uploadPdfBuffer(req.file.buffer, fixFilenameEncoding(req.file.originalname));
    await resultService.replacePdfFile(req.params.id, cloudinaryInfo);
    res.json({ pdfFile: cloudinaryInfo });
  })
);

router.put(
  "/:id/replace-excel",
  param("id").isString().notEmpty(),
  uploadExcel.single("file"),
  asyncHandler(async (req, res) => {
    if (!req.file) throw new AppError("No file uploaded", 400);
    const searchFields = parseSearchFields(req.body.searchFields);
    const { columns, rows } = parseWorkbookBuffer(req.file.buffer);
    validateMappedColumns(columns, searchFields);
    const count = await resultService.importStudents(req.params.id, columns, rows, searchFields);
    res.json({ studentCount: count, columns });
  })
);

router.put(
  "/:id/status",
  param("id").isString().notEmpty(),
  body("status").isIn(["draft", "published", "hidden"]),
  validateRequest,
  asyncHandler(async (req, res) => {
    if (req.body.status === "published") {
      const existing = await resultService.getResultById(req.params.id);
      if (!existing.searchFields || existing.studentCount === 0) {
        throw new AppError("Cannot publish a result before students have been imported and search fields configured", 400);
      }
    }
    const updated = await resultService.updateResultStatus(req.params.id, req.body.status);
    res.json(updated);
  })
);

router.delete(
  "/:id",
  param("id").isString().notEmpty(),
  validateRequest,
  asyncHandler(async (req, res) => {
    await resultService.deleteResult(req.params.id);
    res.status(204).send();
  })
);

function validateMappedColumns(columns: string[], searchFields: SearchFieldMapping) {
  if (!columns.includes(searchFields.fieldOne.column)) {
    throw new AppError(`Mapped column "${searchFields.fieldOne.column}" was not found in the uploaded file`, 400);
  }
  if (searchFields.fieldCount === 2 && searchFields.fieldTwo && !columns.includes(searchFields.fieldTwo.column)) {
    throw new AppError(`Mapped column "${searchFields.fieldTwo.column}" was not found in the uploaded file`, 400);
  }
}

// Rename a column across the result's metadata and every student document.
router.put(
  "/:id/columns/rename",
  param("id").isString().notEmpty(),
  body("oldName").isString().notEmpty(),
  body("newName").isString().trim().notEmpty(),
  validateRequest,
  asyncHandler(async (req, res) => {
    const updated = await resultService.renameColumn(req.params.id, req.body.oldName, req.body.newName);
    res.json(updated);
  })
);

// Delete a column entirely - across the result's metadata and every student
// document. Blocked if the column is currently used as a search field.
router.post(
  "/:id/columns/delete",
  param("id").isString().notEmpty(),
  body("column").isString().notEmpty(),
  validateRequest,
  asyncHandler(async (req, res) => {
    const updated = await resultService.deleteColumn(req.params.id, req.body.column);
    res.json(updated);
  })
);

export default router;
