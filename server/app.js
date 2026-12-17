import { randomUUID } from "node:crypto";
import {
  amountInPaise,
  consultationTime,
  localTime,
  methods,
  midnight,
  periodBounds,
  summarize,
  today,
  validDate,
} from "../public/domain.js";
import { ownerOnly, registerAuth } from "./auth.js";
import { finishApp, makeApp, reject, text } from "./http.js";
import { liveUpdates } from "./live.js";
import { first, transaction } from "./store.js";

const entrySelect = `SELECT e.*, c.name AS clinic, maker.name AS creator, editor.name AS editor,
  maker.role AS creator_role, editor.role AS editor_role FROM entries e
  JOIN clinics c ON c.id = e.clinic_id JOIN users maker ON maker.id = e.created_by
  JOIN users editor ON editor.id = e.updated_by`;
const csvCell = (value) => {
  const str = String(value);
  return `"${(/^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(str) ? `'${str}` : str).replaceAll('"', '""')}"`;
};
const isoLocal = (date) => localTime(new Date(date)).replace("T", " ");

export function createApp(db, { trustProxy = false } = {}) {
  const app = makeApp(trustProxy);
  registerApi(app, db);
  finishApp(app);
  return app;
}

export function registerApi(app, db) {
  const live = liveUpdates();
  app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
  const session = registerAuth(app, db, live.notify);
  app.get("/api/live", live.connect(session));
  const emit = (req, res, data, status = 200) => {
    live.notify(req.user.workspace_id);
    res.status(status).json(data);
  };
  app.get("/api/clinics", async (req, res) => {
    const { rows } = await db.query(
      "SELECT id, name, address, notes, archived FROM clinics WHERE workspace_id = $1 ORDER BY archived, lower(name), id",
      [req.user.workspace_id],
    );
    res.json({ clinics: rows });
  });
  app.post("/api/clinics", ownerOnly, async (req, res) => {
    const id = randomUUID();
    const { name, address, notes } = req.body ?? {};
    await db.query(
      "INSERT INTO clinics(id, workspace_id, name, address, notes) VALUES ($1, $2, $3, $4, $5)",
      [
        id,
        req.user.workspace_id,
        text(name, "Clinic name", 100, true),
        text(address, "Address", 300),
        text(notes, "Notes", 1000),
      ],
    );
    emit(req, res, { id }, 201);
  });
  app.patch("/api/clinics/:id", ownerOnly, async (req, res) => {
    const scope = req.user.workspace_id;
    const { name, address, notes, archived } = req.body ?? {};
    if (archived !== undefined && typeof archived !== "boolean")
      reject(400, "Invalid archive state.");
    const clinic = await first(
      db,
      "UPDATE clinics SET name = coalesce($1, name), address = coalesce($2, address), notes = coalesce($3, notes), archived = coalesce($4, archived) WHERE id = $5 AND workspace_id = $6 RETURNING id",
      [
        name === undefined ? null : text(name, "Clinic name", 100, true),
        address === undefined ? null : text(address, "Address", 300),
        notes === undefined ? null : text(notes, "Notes", 1000),
        archived === undefined ? null : Number(archived),
        req.params.id,
        scope,
      ],
    );
    if (!clinic) reject(404, "Clinic not found.");
    emit(req, res, { id: clinic.id });
  });

  async function entryFields(client, req, current) {
    const { patient, phone, clinic, amount, method, date, notes } =
      req.body ?? {};
    const person = text(patient, "Patient name", 120, true);
    const clinicId = text(clinic, "Clinic", 100, true);
    const site = await first(
      client,
      "SELECT id, archived FROM clinics WHERE id = $1 AND workspace_id = $2 FOR SHARE",
      [clinicId, req.user.workspace_id],
    );
    if (!site || (site.archived && current?.clinic_id !== site.id))
      reject(400, "Choose an active clinic in your workspace.");
    const paise = amountInPaise(amount);
    if (paise === null)
      reject(
        400,
        "Enter a non-negative consultation amount with up to two decimal places.",
      );
    if (!methods.includes(method)) reject(400, "Choose a payment method.");
    const when = consultationTime(date);
    if (!when) reject(400, "Enter a valid consultation date and time.");
    return [
      clinicId,
      person,
      text(phone, "Phone", 40),
      paise,
      method,
      when,
      text(notes, "Notes", 1000),
    ];
  }

  app.post("/api/entries", async (req, res) => {
    const id = randomUUID();
    const now = new Date().toISOString();
    await transaction(db, async (client) => {
      await client.query(
        "INSERT INTO entries VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)",
        [
          id,
          req.user.workspace_id,
          ...(await entryFields(client, req)),
          req.user.id,
          req.user.id,
          now,
          now,
        ],
      );
    });
    emit(req, res, { id }, 201);
  });
  app.patch("/api/entries/:id", async (req, res) => {
    const scope = req.user.workspace_id;
    const id = req.params.id;
    await transaction(db, async (client) => {
      const current = await first(
        client,
        "SELECT clinic_id FROM entries WHERE id = $1 AND workspace_id = $2 FOR UPDATE",
        [id, scope],
      );
      if (!current) reject(404, "Entry not found.");
      await client.query(
        "UPDATE entries SET clinic_id = $1, patient = $2, phone = $3, amount = $4, method = $5, occurred_at = $6, notes = $7, updated_by = $8, updated_at = $9 WHERE id = $10 AND workspace_id = $11",
        [
          ...(await entryFields(client, req, current)),
          req.user.id,
          new Date().toISOString(),
          id,
          scope,
        ],
      );
    });
    emit(req, res, { id });
  });
  app.delete("/api/entries/:id", ownerOnly, async (req, res) => {
    if (
      !(
        await db.query(
          "DELETE FROM entries WHERE id = $1 AND workspace_id = $2",
          [req.params.id, req.user.workspace_id],
        )
      ).rowCount
    )
      reject(404, "Entry not found.");
    emit(req, res, { ok: true });
  });

  async function filter(req, from, to, isTable = false) {
    const clauses = ["e.workspace_id = $1"];
    const args = [req.user.workspace_id];
    const bind = (clause, value) =>
      clauses.push(`${clause} $${args.push(value)}`);
    if (from) {
      bind("e.occurred_at >=", midnight(from));
    }
    if (to) {
      bind("e.occurred_at <", midnight(to));
    }
    const clinic = text(req.query.clinic, "Clinic", 100);
    if (clinic) {
      bind("e.clinic_id =", clinic);
    }
    if (isTable && req.query.method) {
      if (!methods.includes(req.query.method))
        reject(400, "Invalid payment method.");
      bind("e.method =", req.query.method);
    }
    const { rows } = await db.query(
      `${entrySelect} WHERE ${clauses.join(" AND ")} ORDER BY e.occurred_at DESC, e.id DESC`,
      args,
    );
    const query = isTable
      ? text(req.query.search, "Search", 120).toLocaleLowerCase("en-IN")
      : "";
    return query
      ? rows.filter((row) =>
          row.patient.toLocaleLowerCase("en-IN").includes(query),
        )
      : rows;
  }
  app.get("/api/report", async (req, res) => {
    const { period = "daily", date = today() } = req.query;
    if (!["daily", "weekly", "monthly"].includes(period) || !validDate(date))
      reject(400, "Choose a valid report period and date.");
    const bounds = periodBounds(date, period);
    res.json({
      bounds,
      ...summarize(await filter(req, bounds.start, bounds.end), bounds.days),
    });
  });

  function tableRows(req) {
    const { from = "", to = "" } = req.query;
    if (
      (from && !validDate(from)) ||
      (to && !validDate(to)) ||
      (from && to && from > to)
    )
      reject(400, "Enter a valid date range.");
    return filter(req, from, to ? periodBounds(to, "daily").end : "", true);
  }
  app.get("/api/entries", async (req, res) => {
    const rows = await tableRows(req);
    const page = Math.max(
      1,
      Math.min(
        Math.ceil(rows.length / 30) || 1,
        Math.trunc(Number(req.query.page)) || 1,
      ),
    );
    res.json({
      rows: rows.slice((page - 1) * 30, page * 30),
      count: rows.length,
      page,
    });
  });
  app.get("/api/entries.csv", async (req, res) => {
    const header = [
      "Patient",
      "Phone",
      "Clinic",
      "Amount (INR)",
      "Payment method",
      "Consultation (IST)",
      "Notes",
      "Created by",
      "Created at (IST)",
      "Last edited by",
      "Last edited at (IST)",
    ];
    const rows = (await tableRows(req)).map((e) => [
      e.patient,
      e.phone,
      e.clinic,
      (e.amount / 100).toFixed(2),
      e.method,
      isoLocal(e.occurred_at),
      e.notes,
      e.creator,
      isoLocal(e.created_at),
      e.editor,
      isoLocal(e.updated_at),
    ]);
    res
      .attachment("clinic-ledger-entries.csv")
      .type("text/csv")
      .send(
        `\uFEFF${[header, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n")}\r\n`,
      );
  });
}
