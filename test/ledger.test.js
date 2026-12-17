import assert from "node:assert/strict";
import { createHash, randomUUID, scryptSync } from "node:crypto";
import { EventEmitter } from "node:events";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import {
  amountInPaise,
  consultationTime,
  midnight,
  money,
  periodBounds,
  validDate,
} from "../public/domain.js";
import {
  authView,
  dashboardView,
  entryDialog,
  todayView,
} from "../public/views.js";
import { registerApi } from "../server/app.js";
import { liveUpdates } from "../server/live.js";
import { migrate, requireSchema } from "../server/migrations.js";
import { importSqlite } from "../server/sqlite-import.js";
import { openStore } from "../server/store.js";

const owner = {
  name: "Test Doctor",
  email: "doctor@example.com",
  password: "test password only",
};
const other = {
  name: "Other Doctor",
  email: "other@example.com",
  password: "test password only",
};
const staff = {
  name: "Test Staff",
  email: "staff@example.com",
  password: "a staff test password",
};
const consultation = {
  patient: "Example Patient",
  phone: "",
  amount: "500.25",
  method: "Cash",
  date: "2026-03-02T09:01",
  notes: "",
};

async function testDatabase(t) {
  const url = process.env.TEST_DATABASE_URL;
  if (!url || new URL(url).pathname !== "/clinic_ledger_test") {
    throw new Error(
      "Set TEST_DATABASE_URL to a disposable database named clinic_ledger_test.",
    );
  }
  const admin = openStore(url);
  const schema = `ledger_${randomUUID().replaceAll("-", "")}`;
  try {
    await admin.query(`CREATE SCHEMA ${schema}`);
  } catch (error) {
    await admin.end();
    throw error;
  }
  const scoped = new URL(url);
  scoped.searchParams.set("options", `-c search_path=${schema}`);
  const db = openStore(scoped.href);
  t.after(async () => {
    try {
      await db.end();
      await admin.query(`DROP SCHEMA ${schema} CASCADE`);
    } finally {
      await admin.end();
    }
  });
  await migrate(db);
  return { db, url: scoped.href };
}

test("PostgreSQL persists entries across connections and reapplies migrations safely", async (t) => {
  const { db, url } = await testDatabase(t);
  const request = await fixture(t, db);
  const cookie = (await signup(request)).cookie;
  const site = (await clinic(request, cookie)).data.id;
  const added = await request("post", "/api/entries", {
    cookie,
    body: { ...consultation, clinic: site },
  });
  assert.equal(added.status, 201);
  const reopened = openStore(url);
  try {
    await migrate(reopened);
    await requireSchema(reopened);
    assert.equal(
      (await reopened.query("SELECT name FROM clinics")).rows[0].name,
      "Test Clinic",
    );
    assert.equal(
      (await reopened.query("SELECT amount FROM entries")).rows[0].amount,
      50025,
    );
  } finally {
    await reopened.end();
  }
});

async function fixture(t, store) {
  const db = store ?? (await testDatabase(t)).db;
  const routes = new Map();
  const app = {};
  let guards = [];
  for (const method of ["get", "post", "patch", "delete"]) {
    app[method] = (path, ...actions) =>
      routes.set(`${method} ${path}`, [...guards, ...actions]);
  }
  app.use = (_path, guard) => {
    guards = [...guards, guard];
  };
  registerApi(app, db);

  return async (method, path, { cookie, query = {}, body, id } = {}) => {
    const req = {
      body,
      headers: { cookie },
      ip: "127.0.0.1",
      params: { id },
      query,
    };
    const result = { status: 200 };
    const res = {
      status(code) {
        result.status = code;
        return this;
      },
      cookie(name, value, attributes) {
        result.cookie = `${name}=${value}`;
        result.cookieOptions = attributes;
      },
      json(data) {
        result.data = data;
        return this;
      },
      attachment(name) {
        result.filename = name;
        return this;
      },
      type() {
        return this;
      },
      send(body) {
        result.data = body;
        return this;
      },
    };
    for (const handler of routes.get(`${method} ${path}`)) {
      let next = false;
      try {
        await handler(req, res, () => {
          next = true;
        });
      } catch (error) {
        if (!error.status) throw error;
        return { status: error.status, error: error.message };
      }
      if (!next) break;
    }
    return result;
  };
}

const signup = (request, body = owner) =>
  request("post", "/api/signup", { body });
const clinic = (request, cookie, name = "Test Clinic") =>
  request("post", "/api/clinics", {
    cookie,
    body: { name, address: "Test address", notes: "Test notes" },
  });

function legacyDatabase(t, { broken = false } = {}) {
  const directory = mkdtempSync(join(tmpdir(), "clinic-ledger-test-"));
  const source = join(directory, "test.sqlite");
  const db = new DatabaseSync(source);
  t.after(() => {
    db.close();
    rmSync(directory, { recursive: true });
  });
  db.exec(
    "PRAGMA journal_mode = WAL; PRAGMA wal_autocheckpoint = 0; PRAGMA user_version = 1;",
  );
  db.exec(
    readFileSync(new URL("./fixtures/sqlite-v1.sql", import.meta.url), "utf8"),
  );
  const salt = "019b7bb8faff37000455cb017c5e4223";
  const password = `${salt}:${scryptSync(owner.password, salt, 64).toString("hex")}`;
  const invitation = "synthetic-invite-code";
  const hash = createHash("sha256").update(invitation).digest("hex");
  const when = consultationTime(consultation.date);
  db.prepare("INSERT INTO workspaces VALUES (?, ?)").run(
    "practice",
    "Legacy Practice",
  );
  const insert = db.prepare("INSERT INTO users VALUES (?, ?, ?, ?, ?, ?, ?)");
  insert.run(
    "owner",
    "practice",
    owner.name,
    owner.email,
    password,
    "owner",
    1,
  );
  insert.run(
    "inactive",
    "practice",
    "Former Staff",
    "inactive@example.test",
    password,
    "staff",
    0,
  );
  db.prepare("INSERT INTO clinics VALUES (?, ?, ?, ?, ?, ?)").run(
    "clinic",
    "practice",
    "Old Clinic",
    "",
    "",
    1,
  );
  db.prepare("INSERT INTO invites VALUES (?, ?, ?, ?, ?)").run(
    "invite",
    "practice",
    staff.email,
    hash,
    Date.now() + 3600000,
  );
  db.prepare("INSERT INTO sessions VALUES (?, ?, ?)").run(
    "old-session",
    "owner",
    Date.now() + 3600000,
  );
  if (broken) db.exec("PRAGMA foreign_keys = OFF;");
  db.prepare(
    "INSERT INTO entries VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
  ).run(
    "entry",
    "practice",
    broken ? "missing" : "clinic",
    "Invented Patient",
    "",
    50250,
    "Cash",
    when,
    "",
    "inactive",
    "owner",
    when,
    when,
  );
  return { source, invitation };
}

test("legacy import preserves accounts, invites, archived clinics and entry attribution, but not sessions", async (t) => {
  const { db } = await testDatabase(t);
  const { source, invitation } = legacyDatabase(t);
  const original = readFileSync(source);
  const wal = readFileSync(`${source}-wal`);
  assert.deepEqual(await importSqlite(db, source), {
    workspaces: 1,
    users: 2,
    invites: 1,
    clinics: 1,
    entries: 1,
  });
  assert.deepEqual(readFileSync(source), original);
  assert.deepEqual(readFileSync(`${source}-wal`), wal);
  assert.equal(
    (await db.query("SELECT count(*) AS count FROM sessions")).rows[0].count,
    0,
  );
  assert.equal(await importSqlite(db, `${source}.missing`), null);
  const request = await fixture(t, db);
  const session = await request("post", "/api/login", { body: owner });
  assert.equal(session.data.user.workspace, "Legacy Practice");
  const rows = (
    await request("get", "/api/entries", { cookie: session.cookie })
  ).data.rows;
  assert.equal(rows[0].amount, 50250);
  assert.equal(rows[0].creator, "Former Staff");
  assert.equal(rows[0].editor, owner.name);
  assert.equal(
    (await request("get", "/api/clinics", { cookie: session.cookie })).data
      .clinics[0].archived,
    1,
  );
  assert.equal(
    (
      await request("post", "/api/accept", {
        body: { ...staff, code: invitation },
      })
    ).data.user.role,
    "staff",
  );
});

test("legacy import rolls back on invalid foreign keys and refuses to merge into live data", async (t) => {
  const { db } = await testDatabase(t);
  const { source } = legacyDatabase(t, { broken: true });
  await assert.rejects(importSqlite(db, source), { code: "23503" });
  assert.equal(
    (await db.query("SELECT count(*) AS count FROM users")).rows[0].count,
    0,
  );
  assert.equal(
    (await db.query("SELECT count(*) AS count FROM sqlite_imports")).rows[0]
      .count,
    0,
  );
  const request = await fixture(t, db);
  await signup(request);
  await assert.rejects(importSqlite(db, source), /destination is not empty/);
  assert.equal(
    (await db.query("SELECT count(*) AS count FROM users")).rows[0].count,
    1,
  );
});

test("INR, precise paise and Kolkata period bounds including Monday and midnight", () => {
  assert.equal(money(12500000), "₹1,25,000");
  assert.equal(amountInPaise("500.25"), 50025);
  assert.equal(amountInPaise("1.001"), null);
  assert.equal(amountInPaise("1e2"), null);
  assert.equal(
    consultationTime("2026-03-02T00:01"),
    "2026-03-01T18:31:00.000Z",
  );
  assert.equal(midnight("2026-03-02"), "2026-03-01T18:30:00.000Z");
  assert.equal(consultationTime("2026-02-30T09:01"), null);
  assert.equal(validDate("2028-02-29"), true);
  assert.equal(periodBounds("2026-03-08", "weekly").start, "2026-03-02");
  assert.equal(periodBounds("2026-03-08", "weekly").end, "2026-03-09");
  assert.equal(periodBounds("2028-02-08", "monthly").days.length, 29);
});

test("owner can sign in and sign out; private endpoints need a valid session", async (t) => {
  const request = await fixture(t);
  assert.equal((await request("get", "/api/clinics")).status, 401);
  const account = await signup(request);
  assert.equal(account.data.user.role, "owner");
  assert.equal(account.cookieOptions.httpOnly, true);
  assert.equal((await signup(request)).status, 409);
  assert.equal(
    (
      await request("post", "/api/login", {
        body: { ...owner, password: "incorrect password" },
      })
    ).status,
    401,
  );
  const session = await request("post", "/api/login", { body: owner });
  assert.equal(session.data.user.name, owner.name);
  await request("post", "/api/logout", { cookie: session.cookie });
  assert.equal(
    (await request("get", "/api/session", { cookie: session.cookie })).status,
    401,
  );
});

test("Preview sign-in sets an iframe-compatible cookie without a forwarded protocol", async (t) => {
  const { start } = JSON.parse(
    readFileSync(new URL("../.revolte/preview.json", import.meta.url), "utf8"),
  );
  const launcher = readFileSync(
    new URL(`../${start.split(" ")[1]}`, import.meta.url),
    "utf8",
  );
  const previous = process.env.COOKIE_SECURE;
  if (/(?:^|\s)COOKIE_SECURE=1\s/.test(launcher))
    process.env.COOKIE_SECURE = "1";
  else delete process.env.COOKIE_SECURE;
  try {
    const request = await fixture(t);
    await signup(request);
    const session = await request("post", "/api/login", { body: owner });
    assert.equal(session.cookieOptions.secure, true);
    assert.equal(session.cookieOptions.sameSite, "none");
    assert.equal(session.cookieOptions.partitioned, true);
    const current = await request("get", "/api/session", {
      cookie: session.cookie,
    });
    assert.equal(current.data.user.email, owner.email);
  } finally {
    if (previous === undefined) delete process.env.COOKIE_SECURE;
    else process.env.COOKIE_SECURE = previous;
  }
});

test("the embedded sign-in page offers a standalone link", () => {
  assert.match(
    authView("login", null, true),
    /target="_blank"[^>]*>Open sign-in in a new tab/,
  );
  assert.doesNotMatch(authView("login", null), /Open sign-in in a new tab/);
});

test("a workspace cannot read or modify another doctor’s data", async (t) => {
  const request = await fixture(t);
  const a = (await signup(request)).cookie;
  const b = (await signup(request, other)).cookie;
  const site = (await clinic(request, a)).data.id;
  const record = await request("post", "/api/entries", {
    cookie: a,
    body: { ...consultation, clinic: site },
  });
  assert.equal(record.status, 201);
  assert.deepEqual(
    (await request("get", "/api/clinics", { cookie: b })).data.clinics,
    [],
  );
  assert.equal(
    (
      await request("get", "/api/report", {
        cookie: b,
        query: { date: "2026-03-02", clinic: site },
      })
    ).data.total,
    0,
  );
  assert.equal(
    (await request("get", "/api/entries", { cookie: b })).data.count,
    0,
  );
  assert.equal(
    (
      await request("post", "/api/entries", {
        cookie: b,
        body: { ...consultation, clinic: site },
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await request("patch", "/api/clinics/:id", {
        cookie: b,
        id: site,
        body: { name: "Wrong workspace" },
      })
    ).status,
    404,
  );
  assert.equal(
    (
      await request("patch", "/api/entries/:id", {
        cookie: b,
        id: record.data.id,
        body: { ...consultation, clinic: site },
      })
    ).status,
    404,
  );
});

test("staff invites are email-bound and single-use; revocation keeps attributed entries", async (t) => {
  const request = await fixture(t);
  const a = (await signup(request)).cookie;
  const site = (await clinic(request, a)).data.id;
  const invite = await request("post", "/api/invites", {
    cookie: a,
    body: { email: staff.email },
  });
  assert.equal(invite.status, 201);
  const pending = await request("get", "/api/team", { cookie: a });
  assert.equal(pending.data.invites[0].email, staff.email);
  assert.equal("token_hash" in pending.data.invites[0], false);
  const code = invite.data.code;
  assert.equal(
    (
      await request("post", "/api/accept", {
        body: { ...staff, email: other.email, code },
      })
    ).status,
    400,
  );
  const member = await request("post", "/api/accept", {
    body: { ...staff, code },
  });
  assert.equal(member.data.user.role, "staff");
  assert.equal(
    (await request("post", "/api/accept", { body: { ...staff, code } })).status,
    400,
  );
  const b = member.cookie;
  assert.equal((await request("get", "/api/team", { cookie: b })).status, 403);
  assert.equal(
    (
      await request("post", "/api/invites", {
        cookie: b,
        body: { email: other.email },
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await request("post", "/api/clinics", {
        cookie: b,
        body: { name: "Forbidden" },
      })
    ).status,
    403,
  );
  const record = (
    await request("post", "/api/entries", {
      cookie: a,
      body: { ...consultation, clinic: site },
    })
  ).data.id;
  assert.equal(
    (
      await request("patch", "/api/entries/:id", {
        cookie: b,
        id: record,
        body: { ...consultation, patient: "Edited Patient", clinic: site },
      })
    ).status,
    200,
  );
  assert.equal(
    (await request("delete", "/api/entries/:id", { cookie: b, id: record }))
      .status,
    403,
  );
  const secondSession = (await request("post", "/api/login", { body: staff }))
    .cookie;
  assert.equal(
    (
      await request("delete", "/api/team/:id", {
        cookie: a,
        id: member.data.user.id,
      })
    ).status,
    200,
  );
  assert.equal(
    (await request("get", "/api/entries", { cookie: b })).status,
    401,
  );
  assert.equal(
    (await request("get", "/api/entries", { cookie: secondSession })).status,
    401,
  );
  const { rows } = (await request("get", "/api/entries", { cookie: a })).data;
  assert.equal(rows[0].creator, owner.name);
  assert.equal(rows[0].editor, staff.name);
  assert.equal(rows[0].patient, "Edited Patient");
});

test("archiving preserves entries, blocks new entries, and allows restoration", async (t) => {
  const request = await fixture(t);
  const a = (await signup(request)).cookie;
  const id = (await clinic(request, a)).data.id;
  const row = (
    await request("post", "/api/entries", {
      cookie: a,
      body: { ...consultation, clinic: id },
    })
  ).data.id;
  assert.equal(
    (
      await request("patch", "/api/clinics/:id", {
        cookie: a,
        id,
        body: { name: "Renamed Clinic", archived: true },
      })
    ).status,
    200,
  );
  assert.equal(
    (
      await request("post", "/api/entries", {
        cookie: a,
        body: { ...consultation, clinic: id },
      })
    ).status,
    400,
  );
  assert.equal(
    (await request("get", "/api/entries", { cookie: a })).data.rows[0].clinic,
    "Renamed Clinic",
  );
  assert.equal(
    (
      await request("patch", "/api/entries/:id", {
        cookie: a,
        id: row,
        body: { ...consultation, clinic: id },
      })
    ).status,
    200,
  );
  await request("patch", "/api/clinics/:id", {
    cookie: a,
    id,
    body: { archived: false },
  });
  assert.equal(
    (
      await request("post", "/api/entries", {
        cookie: a,
        body: { ...consultation, clinic: id },
      })
    ).status,
    201,
  );
  assert.equal(
    (await request("delete", "/api/entries/:id", { cookie: a, id: row }))
      .status,
    200,
  );
  assert.equal(
    (await request("get", "/api/entries", { cookie: a })).data.count,
    1,
  );
});

test("reports and CSV use inclusive Kolkata date filters, payment splits and matching clinics", async (t) => {
  const request = await fixture(t);
  const cookie = (await signup(request)).cookie;
  const a = (await clinic(request, cookie)).data.id;
  const b = (await clinic(request, cookie, "Second Clinic")).data.id;
  for (const body of [
    { clinic: a },
    { clinic: a, date: "2026-03-01T23:59" },
    {
      clinic: b,
      date: "2026-03-02T00:00",
      method: "GPay",
      patient: "=Example, Name",
      amount: "100",
    },
  ]) {
    assert.equal(
      (
        await request("post", "/api/entries", {
          cookie,
          body: { ...consultation, ...body },
        })
      ).status,
      201,
    );
  }
  const daily = (
    await request("get", "/api/report", {
      cookie,
      query: { date: "2026-03-02" },
    })
  ).data;
  assert.equal(daily.total, 60025);
  assert.equal(daily.cash, 50025);
  assert.equal(daily.digital, 10000);
  assert.equal(daily.count, 2);
  assert.equal(daily.byMethod.GPay, 10000);
  assert.equal(daily.byClinic[b], 10000);
  const weekly = (
    await request("get", "/api/report", {
      cookie,
      query: { date: "2026-03-08", period: "weekly", clinic: a },
    })
  ).data;
  assert.equal(weekly.byDay["2026-03-02"], 50025);
  assert.equal(weekly.total, 50025);
  const monthly = (
    await request("get", "/api/report", {
      cookie,
      query: { date: "2026-03-08", period: "monthly" },
    })
  ).data;
  assert.equal(monthly.count, 3);
  const query = {
    from: "2026-03-02",
    to: "2026-03-02",
    clinic: b,
    method: "GPay",
    search: "example",
  };
  assert.equal(
    (await request("get", "/api/entries", { cookie, query })).data.count,
    1,
  );
  const csv = await request("get", "/api/entries.csv", { cookie, query });
  assert.equal(csv.filename, "clinic-ledger-entries.csv");
  assert.match(csv.data, /"'=Example, Name"/);
  assert.doesNotMatch(csv.data, /Example Patient/);
  assert.equal(
    (
      await request("get", "/api/entries", {
        cookie,
        query: { from: "2026-03-03", to: "2026-03-02" },
      })
    ).status,
    400,
  );
});

test("live updates notify only matching sessions and close revoked sessions", async () => {
  const live = liveUpdates();
  const active = new Set(["a", "b"]);
  const handler = live.connect(async (session) => active.has(session));
  async function client(scope) {
    const response = new EventEmitter();
    const messages = [];
    response.set = response.flushHeaders = () => {};
    response.write = (line) => {
      messages.push(line);
      return true;
    };
    response.end = (line) => {
      messages.push(line);
      response.emit("close");
    };
    await handler({ session: scope, user: { workspace_id: scope } }, response);
    return { response, messages };
  }
  const a = await client("a");
  const b = await client("b");
  try {
    await live.notify("a");
    assert.match(a.messages[1], /event: change/);
    assert.equal(b.messages.length, 1);
    active.delete("a");
    await live.notify("a");
    assert.match(a.messages[2], /event: revoked/);
  } finally {
    a.response.emit("close");
    b.response.emit("close");
  }
});

test("rendered template offers fast-entry defaults, escapes labels, and provides chart value tables", () => {
  const state = {
    user: { role: "owner" },
    currentClinic: "clinic-a",
    clinics: [{ id: "clinic-a", name: "<Example & clinic>", archived: 0 }],
    entries: { rows: [], count: 0 },
    date: "2026-03-02",
    period: "weekly",
    dateFrom: "2026-03-02",
    dateTo: "2026-03-08",
    reportClinic: "",
    search: "",
    filterMethod: "",
    report: {
      bounds: periodBounds("2026-03-02", "weekly"),
      count: 1,
      total: 600,
      cash: 400,
      digital: 200,
      byMethod: { Cash: 400 },
      byClinic: { "clinic-a": 600 },
      byDay: { "2026-03-02": 600 },
    },
  };
  assert.match(todayView(state), /Current clinic/);
  assert.doesNotMatch(todayView(state), /<Example & clinic>/);
  assert.match(entryDialog(state), /value="clinic-a" selected/);
  assert.match(entryDialog(state), /value="Cash" checked/);
  assert.match(dashboardView(state, "/api/entries.csv"), /View daily values/);
  assert.match(dashboardView(state, "/api/entries.csv"), /Cash vs digital/);
});
