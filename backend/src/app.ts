import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";

import academicYearsRouter from "./routes/academicYears";
import departmentsRouter from "./routes/departments";
import resultsRouter from "./routes/results";
import publicRouter from "./routes/public";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler";

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: process.env.CORS_ORIGIN?.split(",") ?? "*",
      credentials: true,
    })
  );
  app.use(express.json({ limit: "1mb" }));
  app.use(morgan(process.env.NODE_ENV === "production" ? "combined" : "dev"));

  app.get("/api/health", (_req, res) => res.json({ status: "ok" }));

  app.use("/api/academic-years", academicYearsRouter);
  app.use("/api/departments", departmentsRouter);
  app.use("/api/results", resultsRouter);
  app.use("/api/public", publicRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
