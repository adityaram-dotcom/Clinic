# Sugar and Scale Clinic Ledger

A private, mobile-first consultation revenue tracker for doctors and their invited staff. The ledger uses Node.js 22.16+, Express, and PostgreSQL 14 or newer.

## Start locally

```sh
npm ci
# Set DATABASE_URL for a PostgreSQL database you created for the app.
npm run db:migrate
npm start
```

Open `http://localhost:3000`. Create a doctor account and add a clinic. Staff invitations are created under **Team**. Copy the invitation link or send it through your email app; the app does not send email itself. Staff need the invited email address and the invite link or code to join. An active email belongs to one workspace at a time. Owners can delete entries and manage team access; staff can add or edit entries and view reports.

Consultations use India Standard Time. The dashboard clinic filter applies to totals and the entry table. The table uses the selected period by default; change or clear its From and To fields to search or export a different range.

## Development

| Command                | Purpose                                                               |
| ---------------------- | --------------------------------------------------------------------- |
| `npm run dev`          | Start with a Node.js file watcher                                     |
| `npm run build`        | Check server and browser entry-point syntax; the UI needs no bundling |
| `npm test`             | Run tests against a disposable PostgreSQL database                    |
| `npm run db:migrate`   | Apply pending schema migrations to the configured database            |
| `npm run db:import`    | Import an older SQLite database into an empty PostgreSQL database     |
| `npm run lint`         | Run ESLint                                                            |
| `npm run format:check` | Check Prettier formatting                                             |

## Configuration and data

Set environment variables through the shell or hosting environment. The app does not load `.env` automatically. Use a dedicated non-superuser database role with rights to create the schema and write to the database. Require TLS when connecting to a PostgreSQL host over the network.

| Variable        | Default  | Purpose                                                                            |
| --------------- | -------- | ---------------------------------------------------------------------------------- |
| `PORT`          | `3000`   | HTTP port                                                                          |
| `DATABASE_URL`  | Required | PostgreSQL connection URL for this app                                             |
| `COOKIE_SECURE` | `0`      | Set to `1` when clients connect over HTTPS to require secure session cookies       |
| `TRUST_PROXY`   | `0`      | Set to `1` only when the app is reachable solely through one trusted reverse proxy |

Use one app instance for live updates. Back up PostgreSQL and verify restoration; there is no destructive down migration. Enable HTTPS and disable buffering for `/api/live` on the reverse proxy. Review access, backup retention and applicable patient privacy requirements before storing real names or phone numbers. Use test data only in Preview.

### Moving from SQLite

1. Take a SQLite backup and stop the old app before importing so the database and its WAL cannot change during the copy.
2. Point `DATABASE_URL` at a new, empty PostgreSQL database and run `npm run db:migrate`.
3. Run `npm run db:import -- data/clinic-ledger.sqlite` (or give the path to the SQLite file holding the data you want to move).
4. Start the app with `npm start`. Review the imported clinics and totals, then have users sign in with the same email and password. The import preserves accounts, pending invitations, and attributed entries, but not active sessions.

The import preserves the original SQLite file and will not merge into a populated PostgreSQL database. It commits all imported rows together and safely skips a repeat import. To roll back, stop the PostgreSQL app and start the previous SQLite version against the unchanged SQLite database. PostgreSQL changes made after the import are not copied back; retain a PostgreSQL backup before rolling back.

### Preview and automated tests

Restart Preview to switch databases. Preview provisions a PostgreSQL cluster in the sandbox, accessible only via a private Unix socket. The first PostgreSQL start imports `data/preview.sqlite` if it exists and the new database is empty. If your account was created in Preview, sign in there again; the local SQLite file is separate. Preview data persists within the sandbox, not across sandbox replacements.

For `npm test`, set `TEST_DATABASE_URL` to a fresh database named `clinic_ledger_test`. Do not reuse a development, shared, or production database. Tests create and remove uniquely named schemas inside this disposable database and use only invented records.
