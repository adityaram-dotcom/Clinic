import {
  createHash,
  randomBytes,
  randomUUID,
  scrypt,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";
import { reject, text } from "./http.js";
import { first, transaction } from "./store.js";

const derive = promisify(scrypt);
const hash = (value) => createHash("sha256").update(value).digest("hex");
const token = () => randomBytes(32).toString("base64url");
const days = (count) => count * 86_400_000;
const sessionDuration = days(7);

async function encode(password) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${(await derive(password, salt, 64)).toString("hex")}`;
}

async function verify(password, stored) {
  const [salt, digest] = stored?.split(":") ?? [
    "00000000000000000000000000000000",
    "0".repeat(128),
  ];
  return (
    timingSafeEqual(
      Buffer.from(digest, "hex"),
      await derive(password, salt, 64),
    ) && Boolean(stored)
  );
}

function emailOf(value) {
  const email = text(value, "Email", 254, true).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    reject(400, "Enter a valid email address.");
  return email;
}

function passwordOf(value) {
  if (typeof value !== "string" || value.length < 10 || value.length > 128)
    reject(400, "Password must be between 10 and 128 characters.");
  return value;
}

export function ownerOnly(req, _res, next) {
  if (req.user.role !== "owner")
    reject(403, "Only the workspace owner can do that.");
  next();
}

export function registerAuth(app, db, notify) {
  const limits = new Map();
  const rateLimit = (req, _res, next) => {
    const now = Date.now();
    for (const [ip, record] of limits)
      if (record.expiry <= now) limits.delete(ip);
    const record = limits.get(req.ip) ?? {
      expiry: now + 15 * 60_000,
      count: 0,
    };
    if (record.count >= 20 || (limits.size >= 10_000 && !limits.has(req.ip)))
      reject(429, "Too many attempts. Try again in a few minutes.");
    record.count++;
    limits.set(req.ip, record);
    next();
  };
  const sessionHash = (req) => {
    const value = /(?:^|;\s*)clinic_session=([\w-]{43})(?:;|$)/.exec(
      req.headers.cookie ?? "",
    )?.[1];
    return value ? hash(value) : "";
  };
  const findSession = (session, client = db) =>
    first(
      client,
      `SELECT u.id, u.name, u.email, u.role, u.workspace_id, w.name AS workspace
    FROM sessions s JOIN users u ON s.user_id = u.id JOIN workspaces w ON w.id = u.workspace_id
    WHERE s.token_hash = $1 AND s.expires > $2 AND u.active = 1`,
      [session, Date.now()],
    );
  const authenticate = async (req, _res, next) => {
    req.session = sessionHash(req);
    req.user = await findSession(req.session);
    if (!req.user) reject(401, "Please sign in to continue.");
    next();
  };
  function cookie(req, res, raw, maxAge) {
    const secure = req.secure || process.env.COOKIE_SECURE === "1";
    res.cookie("clinic_session", raw, {
      httpOnly: true,
      secure,
      sameSite: secure ? "none" : "lax",
      partitioned: secure,
      maxAge,
      path: "/",
    });
  }
  async function openSession(req, res, id) {
    const raw = token();
    const previous = sessionHash(req);
    const user = await transaction(db, async (client) => {
      if (
        !(await first(
          client,
          "SELECT id FROM users WHERE id = $1 AND active = 1 FOR UPDATE",
          [id],
        ))
      )
        reject(401, "Please sign in to continue.");
      if (previous)
        await client.query("DELETE FROM sessions WHERE token_hash = $1", [
          previous,
        ]);
      await client.query("DELETE FROM sessions WHERE expires <= $1", [
        Date.now(),
      ]);
      await client.query("INSERT INTO sessions VALUES ($1, $2, $3)", [
        hash(raw),
        id,
        Date.now() + sessionDuration,
      ]);
      return findSession(hash(raw), client);
    });
    cookie(req, res, raw, sessionDuration);
    res.json({ user });
  }
  const activeUser = (email) =>
    first(
      db,
      "SELECT id, password FROM users WHERE email = $1 AND active = 1",
      [email],
    );
  async function insertUser(client, values) {
    try {
      await client.query(
        "INSERT INTO users(id, workspace_id, name, email, password, role) VALUES ($1, $2, $3, $4, $5, $6)",
        values,
      );
    } catch (error) {
      if (error.code === "23505" && error.constraint === "active_email")
        reject(409, "An account already exists for this email.");
      throw error;
    }
  }

  app.post("/api/signup", rateLimit, async (req, res) => {
    const { name, email, password } = req.body ?? {};
    const label = text(name, "Name", 100, true);
    const address = emailOf(email);
    const secret = await encode(passwordOf(password));
    const id = randomUUID();
    await transaction(db, async (client) => {
      const workspace = randomUUID();
      await client.query("INSERT INTO workspaces VALUES ($1, $2)", [
        workspace,
        `${label}’s practice`,
      ]);
      await insertUser(client, [
        id,
        workspace,
        label,
        address,
        secret,
        "owner",
      ]);
    });
    await openSession(req, res, id);
  });

  app.post("/api/login", rateLimit, async (req, res) => {
    const address = emailOf(req.body?.email);
    const password = passwordOf(req.body?.password);
    const user = await activeUser(address);
    if (!(await verify(password, user?.password)))
      reject(401, "Email or password is incorrect.");
    await openSession(req, res, user.id);
  });
  app.post("/api/logout", async (req, res) => {
    const session = sessionHash(req);
    const user = await findSession(session);
    await db.query("DELETE FROM sessions WHERE token_hash = $1", [session]);
    if (user) notify(user.workspace_id);
    cookie(req, res, "", 0);
    res.json({ ok: true });
  });

  app.post("/api/accept", rateLimit, async (req, res) => {
    const { name, email, password, code } = req.body ?? {};
    const address = emailOf(email);
    const label = text(name, "Name", 100, true);
    const raw = text(code, "Invite code", 100, true);
    const secret = await encode(passwordOf(password));
    const id = randomUUID();
    const scope = await transaction(db, async (client) => {
      const invite = await first(
        client,
        "SELECT id, workspace_id FROM invites WHERE token_hash = $1 AND expires > $2 AND email = $3 FOR UPDATE",
        [hash(raw), Date.now(), address],
      );
      if (!invite)
        reject(
          400,
          "This invite is invalid, expired, or for a different email.",
        );
      await insertUser(client, [
        id,
        invite.workspace_id,
        label,
        address,
        secret,
        "staff",
      ]);
      await client.query("DELETE FROM invites WHERE id = $1", [invite.id]);
      return invite.workspace_id;
    });
    notify(scope);
    await openSession(req, res, id);
  });

  app.use("/api", authenticate);
  app.get("/api/session", (req, res) => res.json({ user: req.user }));
  app.get("/api/team", ownerOnly, async (req, res) => {
    const scope = req.user.workspace_id;
    const [members, invites] = await Promise.all([
      db.query(
        "SELECT id, name, email, role FROM users WHERE workspace_id = $1 AND active = 1 ORDER BY role, name",
        [scope],
      ),
      db.query(
        "SELECT id, email, expires FROM invites WHERE workspace_id = $1 ORDER BY email",
        [scope],
      ),
    ]);
    res.json({
      members: members.rows,
      invites: invites.rows,
    });
  });
  app.post("/api/invites", ownerOnly, async (req, res) => {
    const address = emailOf(req.body?.email);
    if (await activeUser(address))
      reject(409, "This email already has an active account.");
    const scope = req.user.workspace_id;
    const code = token();
    await db.query(
      `INSERT INTO invites VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT(workspace_id, email) DO UPDATE SET token_hash = excluded.token_hash, expires = excluded.expires`,
      [randomUUID(), scope, address, hash(code), Date.now() + days(7)],
    );
    notify(scope);
    res.status(201).json({ code, email: address });
  });
  app.delete("/api/invites/:id", ownerOnly, async (req, res) => {
    const scope = req.user.workspace_id;
    if (
      !(
        await db.query(
          "DELETE FROM invites WHERE id = $1 AND workspace_id = $2",
          [req.params.id, scope],
        )
      ).rowCount
    )
      reject(404, "Invite not found.");
    notify(scope);
    res.json({ ok: true });
  });
  app.delete("/api/team/:id", ownerOnly, async (req, res) => {
    const scope = req.user.workspace_id;
    await transaction(db, async (client) => {
      if (
        !(
          await client.query(
            "UPDATE users SET active = 0 WHERE id = $1 AND workspace_id = $2 AND role = 'staff' AND active = 1",
            [req.params.id, scope],
          )
        ).rowCount
      )
        reject(404, "Staff member not found.");
      await client.query("DELETE FROM sessions WHERE user_id = $1", [
        req.params.id,
      ]);
    });
    notify(scope);
    res.json({ ok: true });
  });
  return findSession;
}
