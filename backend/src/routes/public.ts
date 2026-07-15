import { Router } from "express";
import { body, query } from "express-validator";
import { asyncHandler } from "../utils/asyncHandler";
import { validateRequest } from "../middleware/validateRequest";
import { AppError } from "../utils/AppError";
import * as resultService from "../services/resultService";
import { searchStudentInResult } from "../services/searchService";

const router = Router();

/**
 * Returns published results for a given academic year + department so the
 * student UI can render the correct dynamic search form (labels and field
 * count come entirely from the admin-configured searchFields mapping).
 */
router.get(
  "/results",
  query("academicYearId").isString().notEmpty(),
  query("departmentId").isString().notEmpty(),
  validateRequest,
  asyncHandler(async (req, res) => {
    const all = await resultService.listResults();
    const filtered = all.filter(
      (r) =>
        r.status === "published" &&
        r.academicYearId === req.query.academicYearId &&
        r.departmentId === req.query.departmentId
    );
    // Only expose what the student UI needs - never leak internal file ids
    const shaped = filtered.map((r) => ({
      id: r.id,
      resultType: r.resultType,
      searchFields: r.searchFields,
      studentCount: r.studentCount,
    }));
    res.json(shaped);
  })
);

router.get(
  "/results/:id",
  asyncHandler(async (req, res) => {
    const result = await resultService.getResultById(req.params.id);
    if (result.status !== "published") {
      throw new AppError("This result is not available", 404);
    }
    res.json({
      id: result.id,
      resultType: result.resultType,
      searchFields: result.searchFields,
      studentCount: result.studentCount,
    });
  })
);

router.post(
  "/search",
  body("resultId").isString().notEmpty(),
  body("fieldOne").isString().trim().notEmpty(),
  body("fieldTwo").optional().isString().trim(),
  validateRequest,
  asyncHandler(async (req, res) => {
    const { resultId, fieldOne, fieldTwo } = req.body;
    const match = await searchStudentInResult(resultId, { fieldOne, fieldTwo });

    if (!match) {
      throw new AppError("No matching student was found. Please check your input.", 404);
    }

    const result = await resultService.getResultById(resultId);

    // `result.columns` is the one authoritative, ordered source of truth for
    // column order (it reflects the original file order, and stays correct
    // even after an admin renames or deletes a column later). The student
    // document itself is a plain object, and JS/Firestore object key order
    // is not something we should rely on for display - so the ordered column
    // list is sent alongside the match instead.
    if (result.resultType === "pdf") {
      if (!result.pdfFile) throw new AppError("PDF result is not available", 500);
      res.json({
        resultType: "pdf",
        student: match,
        columns: result.columns,
        pdfUrl: result.pdfFile.secure_url,
      });
      return;
    }

    res.json({ resultType: "excel", student: match, columns: result.columns });
  })
);

export default router;
