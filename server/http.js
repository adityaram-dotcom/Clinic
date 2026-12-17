import express from "express";
import { fileURLToPath } from "node:url";

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const reject = (status, message) => {
  throw new HttpError(status, message);
};
export function text(value, label, max, required = false) {
  const result = typeof value === "string" ? value.trim() : "";
  if ((required && !result) || result.length > max)
    reject(
      400,
      `${label} must ${required ? "not be empty and " : ""}have at most ${max} characters.`,
    );
  return result;
}

export function makeApp(trustProxy) {
  const app = express();
  app.disable("x-powered-by");
  if (trustProxy) app.set("trust proxy", 1);
  app.use((req, res, next) => {
    res.set({
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "Content-Security-Policy":
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'",
    });
    next();
  });
  app.use(express.static(fileURLToPath(new URL("../public", import.meta.url))));
  app.use(
    "/api",
    (req, res, next) => {
      res.set("Cache-Control", "no-store");
      if (
        ["POST", "PATCH", "DELETE"].includes(req.method) &&
        req.get("X-Clinic-Ledger") !== "1"
      )
        reject(403, "Request could not be verified.");
      next();
    },
    express.json({ limit: "16kb" }),
  );
  return app;
}

export function finishApp(app) {
  app.use("/api", (_req, res) => res.status(404).json({ error: "Not found." }));
  app.use((err, _req, res, next) => {
    if (res.headersSent) return next(err);
    if (err instanceof HttpError)
      return res.status(err.status).json({ error: err.message });
    if (err.status === 400 || err.status === 413)
      return res.status(err.status).json({ error: "Invalid request body." });
    console.error(err.code ?? err.name);
    res.status(500).json({ error: "Something went wrong. Please try again." });
  });
}
