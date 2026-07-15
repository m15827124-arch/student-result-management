import { Router } from "express";
import { body, param } from "express-validator";
import { asyncHandler } from "../utils/asyncHandler";
import { requireAdminAuth } from "../middleware/auth";
import { validateRequest } from "../middleware/validateRequest";
import * as firestoreService from "../services/firestoreService";

const router = Router();

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const all = await firestoreService.listDepartments();
    const publicOnly = req.query.all === "true" ? all : all.filter((d) => !d.isHidden);
    res.json(publicOnly);
  })
);

router.use(requireAdminAuth);

router.post(
  "/",
  body("name").isString().trim().notEmpty().withMessage("name is required"),
  validateRequest,
  asyncHandler(async (req, res) => {
    const created = await firestoreService.createDepartment(req.body.name);
    res.status(201).json(created);
  })
);

router.put(
  "/:id",
  param("id").isString().notEmpty(),
  body("name").optional().isString().trim().notEmpty(),
  body("isHidden").optional().isBoolean(),
  validateRequest,
  asyncHandler(async (req, res) => {
    const updated = await firestoreService.updateDepartment(req.params.id, req.body);
    res.json(updated);
  })
);

router.delete(
  "/:id",
  param("id").isString().notEmpty(),
  validateRequest,
  asyncHandler(async (req, res) => {
    await firestoreService.deleteDepartment(req.params.id);
    res.status(204).send();
  })
);

export default router;
