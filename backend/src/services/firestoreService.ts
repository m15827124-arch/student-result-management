import { db } from "../config/firebase";
import { AppError } from "../utils/AppError";
import { AcademicYear, Department } from "../types";

const academicYearsCol = db.collection("academicYears");
const departmentsCol = db.collection("departments");

// ---------- Academic Years ----------

export const listAcademicYears = async (): Promise<AcademicYear[]> => {
  const snap = await academicYearsCol.orderBy("createdAt", "desc").get();
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as AcademicYear));
};

export const createAcademicYear = async (name: string): Promise<AcademicYear> => {
  const now = new Date();
  const ref = await academicYearsCol.add({ name, isHidden: false, createdAt: now, updatedAt: now });
  const doc = await ref.get();
  return { id: doc.id, ...doc.data() } as AcademicYear;
};

export const updateAcademicYear = async (
  id: string,
  updates: Partial<Pick<AcademicYear, "name" | "isHidden">>
): Promise<AcademicYear> => {
  const ref = academicYearsCol.doc(id);
  const doc = await ref.get();
  if (!doc.exists) throw new AppError("Academic year not found", 404);
  await ref.update({ ...updates, updatedAt: new Date() });
  const updated = await ref.get();
  return { id: updated.id, ...updated.data() } as AcademicYear;
};

export const deleteAcademicYear = async (id: string): Promise<void> => {
  const ref = academicYearsCol.doc(id);
  const doc = await ref.get();
  if (!doc.exists) throw new AppError("Academic year not found", 404);

  const usedByResult = await db.collection("results").where("academicYearId", "==", id).limit(1).get();
  if (!usedByResult.empty) {
    throw new AppError("Cannot delete: this academic year is used by one or more results", 409);
  }
  await ref.delete();
};

// ---------- Departments ----------

export const listDepartments = async (): Promise<Department[]> => {
  const snap = await departmentsCol.orderBy("createdAt", "desc").get();
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as Department));
};

export const createDepartment = async (name: string): Promise<Department> => {
  const now = new Date();
  const ref = await departmentsCol.add({ name, isHidden: false, createdAt: now, updatedAt: now });
  const doc = await ref.get();
  return { id: doc.id, ...doc.data() } as Department;
};

export const updateDepartment = async (
  id: string,
  updates: Partial<Pick<Department, "name" | "isHidden">>
): Promise<Department> => {
  const ref = departmentsCol.doc(id);
  const doc = await ref.get();
  if (!doc.exists) throw new AppError("Department not found", 404);
  await ref.update({ ...updates, updatedAt: new Date() });
  const updated = await ref.get();
  return { id: updated.id, ...updated.data() } as Department;
};

export const deleteDepartment = async (id: string): Promise<void> => {
  const ref = departmentsCol.doc(id);
  const doc = await ref.get();
  if (!doc.exists) throw new AppError("Department not found", 404);

  const usedByResult = await db.collection("results").where("departmentId", "==", id).limit(1).get();
  if (!usedByResult.empty) {
    throw new AppError("Cannot delete: this department is used by one or more results", 409);
  }
  await ref.delete();
};
