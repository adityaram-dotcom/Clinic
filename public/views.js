import { dateLabel, localTime, methods, money, today } from "./domain.js";

const paths = {
  plus: '<path d="M12 5v14M5 12h14"/>',
  today:
    '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-13 5h3"/>',
  chart: '<path d="M3 3v18h18M8 16v-4m5 4V8m5 8V5"/>',
  team: '<path d="M16 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2m19 0v-2a4 4 0 0 0-3-4m-3-11a4 4 0 0 1 0 8"/><circle cx="9.5" cy="8" r="4"/>',
  settings:
    '<circle cx="12" cy="12" r="3"/><path d="m9 3-.7 2.2-2 .9L4 5.4 2.5 8l1.6 1.7v2.6L2.5 14 4 16.6l2.3-.7 2 .9L9 19h3l.7-2.2 2-.9 2.3.7 1.5-2.6-1.6-1.7V9.7L18.5 8 17 5.4l-2.3.7-2-.9L12 3z" transform="translate(1.5 1)"/>',
  clinic:
    '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M9 21v-5h6v5m-6-9h6m-6-4h6"/>',
  money:
    '<rect x="2.5" y="6" width="19" height="12" rx="3"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.1m11.9 0h.1"/>',
  digital:
    '<rect x="2.5" y="5" width="19" height="14" rx="3"/><path d="M3 10h18m-15 5h4"/>',
  left: '<path d="m15 18-6-6 6-6"/>',
  right: '<path d="m9 18 6-6-6-6"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>',
  download: '<path d="M12 3v12m-4-4 4 4 4-4M4 16v4h16v-4"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  edit: '<path d="m14 5 5 5m-2-8 5 5-13 13-6 1 1-6z"/>',
  logout: '<path d="M10 4H4v16h6m4-12 4 4-4 4m-5-4h10"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  shield:
    '<path d="M12 22s7-3 7-10V5l-7-3-7 3v7c0 7 7 10 7 10Z"/><path d="m9 12 2 2 4-4"/>',
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  list: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6m-6 4h6m-6 4h4"/>',
};
export const icon = (key) =>
  `<svg class="icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[key]}</svg>`;
export const esc = (value = "") =>
  String(value).replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        char
      ],
  );
const option = (value, label, current) =>
  `<option value="${esc(value)}"${value === current ? " selected" : ""}>${esc(label)}</option>`;
export const clinicOptions = (clinics, current, placeholder) =>
  `${placeholder ? option("", placeholder, current) : ""}${clinics.map((c) => option(c.id, `${c.name}${c.archived ? " (archived)" : ""}`, current)).join("")}`;
const methodOptions = (current) =>
  methods.map((method) => option(method, method, current)).join("");
const initials = (name) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();
const role = (value) => (value === "owner" ? "Doctor" : "Staff");
const longDay = (date) =>
  dateLabel(date, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
const shortDay = (date) => dateLabel(date, { day: "numeric", month: "short" });
const timestamp = (date) =>
  dateLabel(date, { dateStyle: "medium", timeStyle: "short" });
const brandName = "Sugar and Scale";
const productName = "Clinic Ledger";
const appName = `${brandName} ${productName}`;
export const brand = `<span class="brand"><img src="/mark.svg" width="40" height="40" alt="" /><span><strong>${brandName}</strong> <small>${productName}</small></span></span>`;
const addButton = `<button class="btn primary" data-action="entry">${icon("plus")} Add entry</button>`;

export function authView(mode, invite, embedded = false) {
  const signup = mode === "signup";
  const accept = mode === "accept";
  return `<main class="auth-layout"><section class="auth-main"><div class="auth-brand">${brand}</div><div class="auth-card">
    <div class="eyebrow"><span class="status-dot"></span> PRIVATE PRACTICE WORKSPACE</div>
    <h1>${accept ? "Join your practice" : signup ? "Create your account" : "Welcome back"}</h1>
    <p class="lede">${accept ? "Use the email your doctor invited and set your password." : signup ? "Set up your private ledger and start tracking clinic revenue." : "Sign in to manage consultations, payments and clinic revenue."}</p>
    <form data-form="${mode}" class="form-stack">
    ${signup || accept ? '<label>Full name<input required name="name" autocomplete="name" maxlength="100" autofocus placeholder="Your full name" /></label>' : ""}
    <label>Email address<input required name="email" type="email" autocomplete="email" maxlength="254" placeholder="you@example.com" value="${esc(accept ? invite?.email : "")}" /></label>
    ${accept ? `<label>Invite code<input required name="code" value="${esc(invite?.code)}" autocomplete="off" maxlength="100" /></label>` : ""}
    <label>Password<input required name="password" type="password" autocomplete="${signup || accept ? "new-password" : "current-password"}" minlength="10" maxlength="128" placeholder="${signup || accept ? "At least 10 characters" : "Enter your password"}" /></label>
    <p class="error" role="alert" hidden></p><button class="btn primary auth-submit" type="submit">${accept ? "Accept invitation" : signup ? "Create account" : "Sign in"} ${icon("arrow")}</button>
    </form><div class="auth-links">${signup || accept ? 'Already have an account? <button data-auth="login" class="text-btn">Sign in</button>' : 'New here? <button data-auth="signup" class="text-btn">Create an account</button>'}</div>
    ${accept ? "" : '<button class="text-btn invite-mode" data-auth="accept">I have a staff invite</button>'}
    ${embedded ? '<div class="auth-links"><a href="/" target="_blank" rel="noopener noreferrer">Open sign-in in a new tab</a></div>' : ""}</div>
    <div class="auth-foot">${icon("shield")} Your workspace is shared only with your invited team.</div></section>
    <aside class="auth-feature"><div class="auth-feature-inner"><div class="feature-tag">${icon("clinic")} BUILT FOR MULTI-CLINIC PRACTICES</div>
    <div class="feature-title">Every consultation.<br /><em>One clear ledger.</em></div><p>A little less admin at the end of a busy clinic day.</p>
    <div class="feature-preview"><div class="preview-top"><div class="symbol">${icon("list")}</div><div><strong>Consultation log</strong><small>Example entry</small></div><span class="pill green">Recorded</span></div>
    <div class="preview-line"><span>${icon("clinic")} Lakeside Clinic</span><span>${icon("today")} Today</span></div><div class="preview-bottom"><span>${icon("digital")} GPay</span><strong>₹800</strong></div></div>
    <div class="feature-points"><span>${icon("clock")} Quick patient entry</span><span>${icon("chart")} Clear revenue reports</span></div></div></aside></main>`;
}

const navs = [
  ["today", "today", "Today"],
  ["dashboard", "chart", "Dashboard"],
  ["team", "team", "Team"],
  ["settings", "settings", "Settings"],
];
export function shell(state, content) {
  const { user, page } = state;
  const nav = navs
    .filter(
      ([key]) => user.role === "owner" || !["team", "settings"].includes(key),
    )
    .map(
      ([key, glyph, label]) =>
        `<button class="nav-btn ${key === page ? "selected" : ""}" data-page="${key}"${key === page ? ' aria-current="page"' : ""}>${icon(glyph)} <span>${label}</span></button>`,
    )
    .join("");
  return `<div class="shell"><aside class="sidebar">${brand}<div class="nav-label">WORKSPACE</div><nav aria-label="Workspace">${nav}</nav><div class="sidebar-foot"><span class="avatar">${esc(initials(user.name))}</span><span class="profile"><strong>${esc(user.name)}</strong><small>${role(user.role)}</small></span><button class="icon-btn" data-action="logout" aria-label="Sign out" title="Sign out">${icon("logout")}</button></div></aside>
  <div class="main-column"><header class="topbar"><div class="crumb"><span>Workspace</span>${icon("right")}<strong>${navs.find(([key]) => key === page)?.[2] ?? "Clinic setup"}</strong></div><div class="mobile-brand">${brand}</div><div class="top-actions"><span class="sync"><span class="status-dot"></span><span id="sync-label">${state.connected ? "Live sync" : "Connecting"}</span></span><button class="icon-btn mobile-logout" data-action="logout" aria-label="Sign out">${icon("logout")}</button></div></header>
  <main id="main-content" class="workspace">${content}</main></div></div>`;
}

const heading = (tag, title, description, action = "") =>
  `<header class="page-heading"><div><p class="eyebrow">${tag}</p><h1>${title}</h1><p class="lede">${description}</p></div>${action}</header>`;
export const empty = (glyph, title, description, action = "") =>
  `<div class="empty"><span class="symbol">${icon(glyph)}</span><h3>${title}</h3><p>${description}</p>${action}</div>`;
const panel = (title, sub, body, extra = "") =>
  `<section class="panel ${extra}"><header class="panel-heading"><h2>${title}</h2>${sub ? `<p>${sub}</p>` : ""}</header>${body}</section>`;
const statsTile = (glyph, label, value, caption, highlighted = false) =>
  `<article class="stat ${highlighted ? "featured-stat" : ""}"><div class="stat-top"><span>${label}</span><span class="symbol">${icon(glyph)}</span></div><strong>${value}</strong><small>${caption}</small></article>`;
const percent = (part, total) =>
  total ? Math.round((1000 * part) / total) / 10 : 0;

function stats(data, todayMode = false) {
  const { total, count, cash, digital } = data;
  const cashShare = percent(cash, total);
  return `<div class="stats">${statsTile("money", todayMode ? "Revenue today" : "Consultation revenue", money(total), "Total recorded payments", true)}${statsTile("team", todayMode ? "Patients today" : "Patients", count.toLocaleString("en-IN"), "Consultations recorded")}${statsTile("money", "Cash", money(cash), `${cashShare}% of revenue`)}${statsTile("digital", "Digital", money(digital), `${total ? Number((100 - cashShare).toFixed(1)) : 0}% of revenue`)}</div>`;
}

export function setupView(clinics) {
  return `${heading("GET STARTED", "Set up your clinics", "Add the locations where you see patients. Every consultation belongs to one clinic.")}
  ${panel("Your practice locations", "Start with one clinic; add the rest now or later in Settings.", `<div class="setup-body">${clinics.length ? `<ul class="simple-list">${clinics.map((c) => `<li>${icon("clinic")} <strong>${esc(c.name)}</strong></li>`).join("")}</ul>` : ""}<button class="btn ${clinics.length ? "" : "primary"}" data-action="clinic">${icon("plus")} Add clinic</button>${clinics.length ? `<button class="btn primary" data-action="finish-setup">Go to Today ${icon("right")}</button>` : ""}</div>`)} `;
}

const entryEdit = (entry) =>
  `<button class="icon-btn" data-action="edit-entry" data-id="${entry.id}" aria-label="Edit ${esc(entry.patient)}" title="Edit entry">${icon("edit")}</button>`;
const entryDetails = (entry) =>
  `Created by ${esc(entry.creator)} (${role(entry.creator_role)}) · ${esc(timestamp(entry.created_at))}${entry.created_at !== entry.updated_at ? `<br />Last edited by ${esc(entry.editor)} (${role(entry.editor_role)}) · ${esc(timestamp(entry.updated_at))}` : ""}`;

export function todayView(state) {
  const clinics = state.clinics.filter((c) => !c.archived);
  const records = state.entries;
  const picker = clinics.length
    ? `<div class="current-clinic"><span class="symbol">${icon("clinic")}</span><label>Current clinic<select id="current-clinic">${clinicOptions(clinics, state.currentClinic)}</select></label><div class="clinic-caption"><strong>Quick clinic switch</strong><small>New entries will use your selected clinic.</small></div></div>`
    : `<div class="notice">${icon("clinic")} ${state.user.role === "owner" ? "Add or restore an active clinic in Settings to log a consultation." : "Your doctor needs to add an active clinic before you can log a consultation."}</div>`;
  return `${heading("CONSULTATION LOG", "Today’s patients", `${esc(longDay(today()))} · Asia/Kolkata`, clinics.length ? addButton : "")}${picker}
    ${state.report ? stats(state.report, true) : ""}
    ${panel("Patient log", "All consultations recorded today, newest first.", !records ? '<p class="pending">Loading today’s patients…</p>' : records.rows.length ? `<ul class="patient-list">${records.rows.map((entry) => `<li><span class="avatar patient-avatar">${esc(initials(entry.patient))}</span><div class="patient-main"><strong>${esc(entry.patient)}</strong><small>${esc(entry.clinic)} · ${esc(dateLabel(entry.occurred_at, { hour: "numeric", minute: "2-digit" }))}</small><details class="attribution"><summary>Entry history</summary>${entryDetails(entry)}</details></div><div class="patient-value"><strong>${money(entry.amount)}</strong><small class="pill">${esc(entry.method)}</small></div>${entryEdit(entry)}</li>`).join("")}</ul>${pager(records)}` : empty("list", "No consultations yet today", "Recorded patients will appear here with their clinic and payment details.", clinics.length ? addButton : ""))}`;
}

const pager = (records) =>
  records.count > 30
    ? `<div class="pager"><span>Page ${records.page} of ${Math.ceil(records.count / 30)} · ${records.count.toLocaleString("en-IN")} entries</span><button class="icon-btn" data-action="page-back" aria-label="Previous page" ${records.page === 1 ? "disabled" : ""}>${icon("left")}</button><button class="icon-btn" data-action="page-next" aria-label="Next page" ${records.page >= Math.ceil(records.count / 30) ? "disabled" : ""}>${icon("right")}</button></div>`
    : "";

export function settingsView(state) {
  return `${heading("WORKSPACE SETTINGS", "Clinic settings", "Manage the locations in your practice.", `<button class="btn primary" data-action="clinic">${icon("plus")} Add clinic</button>`)}
  ${panel("Practice locations", "Archiving hides a clinic from new entries without changing past reports.", state.clinics.length ? `<ul class="management-list">${state.clinics.map((c) => `<li><span class="symbol">${icon("clinic")}</span><div class="management-info"><strong>${esc(c.name)}</strong>${c.address ? `<small>${esc(c.address)}</small>` : ""}${c.notes ? `<small>${esc(c.notes)}</small>` : ""}</div><span class="pill ${c.archived ? "" : "green"}">${c.archived ? "Archived" : "Active"}</span><div class="row-actions"><button class="btn" data-action="edit-clinic" data-id="${c.id}">Edit</button><button class="btn" data-action="archive" data-id="${c.id}">${c.archived ? "Restore" : "Archive"}</button></div></li>`).join("")}</ul>` : empty("clinic", "No clinics yet", "Add a clinic to start recording consultations."))}`;
}

export function teamView(state) {
  const team = state.team;
  return `${heading("PRACTICE TEAM", "Team", "Invite staff to help record consultations and review revenue.", `<button class="btn primary" data-action="invite">${icon("plus")} Invite staff</button>`)}
  ${panel("Active members", "Staff can add and edit entries and see reports. Only the owner manages access.", team ? `<ul class="management-list">${team.members.map((m) => `<li><span class="avatar">${esc(initials(m.name))}</span><div class="management-info"><strong>${esc(m.name)}</strong><small>${esc(m.email)}</small></div><span class="pill green">${role(m.role)}</span>${m.role === "staff" ? `<button class="btn danger-lite" data-action="remove" data-id="${m.id}">Remove access</button>` : ""}</li>`).join("")}</ul>` : '<p class="pending">Loading members…</p>')}
  ${panel("Pending invitations", "Invite links expire after seven days and can only be used once.", team?.invites.length ? `<ul class="management-list">${team.invites.map((i) => `<li><span class="symbol">${icon("clock")}</span><div class="management-info"><strong>${esc(i.email)}</strong><small>${i.expires <= Date.now() ? "Expired" : `Expires ${esc(shortDay(i.expires))}`}</small></div><button class="btn" data-action="reinvite" data-email="${esc(i.email)}">New link</button><button class="btn danger-lite" data-action="cancel-invite" data-id="${i.id}">Cancel</button></li>`).join("")}</ul>` : team ? empty("team", "No pending invitations", "New invitations will show up here until accepted.") : '<p class="pending">Loading invitations…</p>')}`;
}

export function dialogFrame(title, subtitle, body) {
  return `<div class="dialog-head"><div><h2 id="dialog-title">${title}</h2><p>${subtitle}</p></div><button class="icon-btn" data-action="close" aria-label="Close dialog">${icon("close")}</button></div>${body}`;
}
const formFooter = (label, destructive = "") =>
  `<p class="error" role="alert" hidden></p><div class="dialog-foot">${destructive}<button type="button" class="btn" data-action="close">Cancel</button><button class="btn primary" type="submit">${label}</button></div>`;

export function entryDialog(state, row) {
  const clinics = state.clinics.filter(
    (c) => !c.archived || row?.clinic_id === c.id,
  );
  const method = row?.method ?? "Cash";
  const date = localTime(row ? new Date(row.occurred_at) : new Date());
  return dialogFrame(
    row ? "Edit consultation" : "Add consultation",
    "Record a payment and the clinic where the patient was seen.",
    `<form class="form-stack dialog-form" data-form="entry" data-id="${row?.id ?? ""}">
    <label>Patient name<input name="patient" required maxlength="120" value="${esc(row?.patient)}" placeholder="Enter patient name" autofocus /></label>
    <div class="form-grid"><label>Clinic<select required name="clinic">${clinicOptions(clinics, row?.clinic_id ?? state.currentClinic, "Select clinic")}</select></label><label>Amount (₹)<input name="amount" type="text" inputmode="decimal" required pattern="[0-9]{1,9}(\\.[0-9]{1,2})?" placeholder="0.00" value="${row ? row.amount / 100 : ""}" /></label></div>
    <fieldset class="methods"><legend>Payment method</legend><div class="method-grid">${methods.map((m) => `<label><input type="radio" name="method" value="${m}" ${method === m ? "checked" : ""}/><span>${m}</span></label>`).join("")}</div></fieldset>
    <details class="optional-fields"${row ? " open" : ""}><summary>Phone, date &amp; notes</summary><div class="form-stack"><label>Phone number <small>Optional</small><input type="tel" name="phone" maxlength="40" value="${esc(row?.phone)}" placeholder="Enter phone number" /></label><label>Date and time (IST)<input name="date" type="datetime-local" required value="${date}" /></label><label>Notes <small>Optional</small><textarea name="notes" maxlength="1000" placeholder="Add a note if needed">${esc(row?.notes)}</textarea></label></div></details>
    ${row ? `<p class="audit-note">${entryDetails(row)}</p>` : ""}${formFooter(row ? "Save changes" : "Save entry", row && state.user.role === "owner" ? `<button type="button" class="btn danger-lite push-left" data-action="delete-entry" data-id="${row.id}">Delete entry</button>` : "")}</form>`,
  );
}

export function clinicDialog(row) {
  return dialogFrame(
    row ? "Edit clinic" : "Add a clinic",
    "Clinic details are visible to your practice team.",
    `<form class="form-stack dialog-form" data-form="clinic" data-id="${row?.id ?? ""}">
    <label>Clinic name<input name="name" required maxlength="100" placeholder="e.g. Lakeside Clinic" value="${esc(row?.name)}" autofocus /></label>
    <label>Address <small>Optional</small><input name="address" maxlength="300" placeholder="Street, area or city" value="${esc(row?.address)}" /></label>
    <label>Notes <small>Optional</small><textarea name="notes" maxlength="1000">${esc(row?.notes)}</textarea></label>${formFooter(row ? "Save changes" : "Add clinic")}</form>`,
  );
}

export function inviteDialog(address = "") {
  return dialogFrame(
    "Invite staff",
    "Create a private invitation link for a staff member’s email address.",
    `<form class="form-stack dialog-form" data-form="invite"><label>Email address<input name="email" required type="email" maxlength="254" placeholder="staff@example.com" value="${esc(address)}" autofocus /></label>${formFooter("Create invite")}</form>`,
  );
}

export function inviteReady(link, email, code) {
  const mail = `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(`Your ${appName} invitation`)}&body=${encodeURIComponent(`Use this link to join ${appName}:\n\n${link}`)}`;
  return dialogFrame(
    "Invitation ready",
    "Copy the link or open your email app to send it. The link expires in seven days.",
    `<div class="form-stack dialog-form"><label>Invite link<input id="invite-link" readonly value="${esc(link)}" /></label><label>Invite code<input readonly value="${esc(code)}" /></label><div class="dialog-foot"><button class="btn" data-action="copy">Copy link</button><a class="btn primary" href="${esc(mail)}">Open email app</a></div></div>`,
  );
}

function trendChart(data, period) {
  if (period === "daily")
    return panel(
      "Daily revenue",
      "Choose Weekly or Monthly to compare revenue across days.",
      empty(
        "chart",
        "One day selected",
        "Switch to a longer period to see your revenue trend.",
      ),
    );
  const points = Object.entries(data.byDay);
  const peak = Math.max(...points.map(([, value]) => value));
  const step = 10 ** Math.floor(Math.log10(Math.max(peak / 4, 100)));
  const tick = Math.ceil(peak / 4 / step) * step || 100;
  const ceiling = tick * 4;
  const ticks = [4, 3, 2, 1, 0].map((n) => money(n * tick));
  return panel(
    "Daily revenue",
    "Consultation revenue by date",
    `<div class="trend-scroll"><div class="trend ${period === "monthly" ? "dense" : ""}"><div class="trend-axis" aria-hidden="true">${ticks.map((t) => `<span>${t}</span>`).join("")}</div><div class="trend-grid" style="--points:${points.length}">${points.map(([date, value], i) => `<div class="trend-slot"><div class="bar-target" tabindex="0" aria-label="${esc(shortDay(date))}: ${money(value)}"><span class="bar" style="--height:${(100 * value) / ceiling}%"></span><span class="chart-tooltip" aria-hidden="true">${esc(shortDay(date))} · ${money(value)}</span></div><span class="bar-date" aria-hidden="true">${period === "weekly" ? esc(dateLabel(date, { weekday: "short" })) : i % 5 === 0 || i === points.length - 1 ? Number(date.slice(-2)) : ""}</span></div>`).join("")}</div></div></div><details class="chart-data"><summary>View daily values</summary><table><thead><tr><th>Date</th><th>Revenue</th></tr></thead><tbody>${points.map(([date, value]) => `<tr><td>${esc(shortDay(date))}</td><td>${money(value)}</td></tr>`).join("")}</tbody></table></details>`,
  );
}

function paymentChart(data) {
  const slice = data.total ? (data.cash / data.total) * 100 : 0;
  const gap = slice > 1 && slice < 99 ? 0.45 : 0;
  const cash = percent(data.cash, data.total);
  return panel(
    "Cash vs digital",
    "Share of consultation revenue",
    `<div class="donut-wrap"><div class="donut"><svg viewBox="0 0 150 150" aria-hidden="true"><circle class="ring-base" cx="75" cy="75" r="60"/>${data.cash ? `<circle class="ring-cash" cx="75" cy="75" r="60" pathLength="100" transform="rotate(-90 75 75)" stroke-dasharray="${slice - gap} ${100 - slice + gap}"/>` : ""}${data.digital ? `<circle class="ring-digital" cx="75" cy="75" r="60" pathLength="100" transform="rotate(-90 75 75)" stroke-dasharray="${100 - slice - gap} ${slice + gap}" stroke-dashoffset="${-slice}"/>` : ""}</svg><div><small>Total revenue</small><strong>${money(data.total)}</strong></div></div><dl class="legend"><div><dt><span class="swatch ring-cash"></span>Cash</dt><dd>${money(data.cash)} <small>${cash}%</small></dd></div><div><dt><span class="swatch ring-digital"></span>Digital</dt><dd>${money(data.digital)} <small>${data.total ? Number((100 - cash).toFixed(1)) : 0}%</small></dd></div></dl></div>`,
  );
}

function breakdown(title, subtitle, rows) {
  return panel(
    title,
    subtitle,
    rows.length
      ? `<table class="breakdown"><thead class="sr-only"><tr><th>Category</th><th>Revenue</th></tr></thead><tbody>${rows.map(([label, amount]) => `<tr><th scope="row">${esc(label)}</th><td>${money(amount)}</td></tr>`).join("")}</tbody></table>`
      : empty(
          "clinic",
          "Nothing to show yet",
          "Revenue from recorded consultations will appear here.",
        ),
  );
}

function entriesTable(records) {
  if (!records) return '<p class="pending">Loading entries…</p>';
  if (!records.rows.length)
    return empty(
      "list",
      "No matching entries",
      "Try a different patient name, clinic, payment method or date range.",
    );
  return `<div class="table-scroll" tabindex="0" aria-label="Consultation entries"><table class="entries-table"><thead><tr><th scope="col">Patient</th><th scope="col">Clinic</th><th scope="col">Date (IST)</th><th scope="col">Method</th><th scope="col">Amount</th><th scope="col">Entry history</th><th scope="col"><span class="sr-only">Actions</span></th></tr></thead><tbody>${records.rows.map((e) => `<tr><th scope="row"><strong>${esc(e.patient)}</strong>${e.phone ? `<small>${esc(e.phone)}</small>` : ""}</th><td>${esc(e.clinic)}</td><td>${esc(timestamp(e.occurred_at))}</td><td><span class="pill">${esc(e.method)}</span></td><td class="amount">${money(e.amount)}</td><td><details class="attribution"><summary>View history</summary>${entryDetails(e)}</details></td><td>${entryEdit(e)}</td></tr>`).join("")}</tbody></table></div>${pager(records)}`;
}

export function dashboardView(state, csv) {
  const {
    period,
    date,
    dateFrom,
    dateTo,
    report: data,
    reportClinic,
    clinics,
    entries,
    search,
    filterMethod,
  } = state;
  const periodControls = `<div class="report-controls"><div class="segmented" role="group" aria-label="Report period">${["daily", "weekly", "monthly"].map((p) => `<button data-period="${p}" aria-pressed="${period === p}">${p[0].toUpperCase() + p.slice(1)}</button>`).join("")}</div><div class="period-picker"><button class="icon-btn" data-action="period-prev" aria-label="Previous period" ${data ? "" : "disabled"}>${icon("left")}</button><label><span class="sr-only">Report date</span><input id="report-date" type="date" value="${date}" min="1900-01-01" max="9998-12-31" /></label><button class="icon-btn" data-action="period-next" aria-label="Next period" ${data ? "" : "disabled"}>${icon("right")}</button></div><label class="clinic-filter">${icon("clinic")}<span class="sr-only">Filter by clinic</span><select id="report-clinic">${clinicOptions(clinics, reportClinic, "All clinics")}</select></label></div>`;
  const range = data
    ? `<p class="range-label">${icon("today")} ${data.bounds.start === data.bounds.last ? esc(longDay(data.bounds.start)) : `${esc(shortDay(data.bounds.start))} – ${esc(dateLabel(data.bounds.last, { day: "numeric", month: "short", year: "numeric" }))}`} <span>· Asia/Kolkata</span></p>`
    : "";
  const charts = data
    ? `${stats(data)}<div class="chart-grid">${trendChart(data, period)}${paymentChart(data)}</div><div class="breakdown-grid">${breakdown("By payment method", "Consultation payments by method", Object.entries(data.byMethod))}${breakdown(
        "By clinic",
        "Consultation revenue by location",
        clinics
          .filter((c) => Object.hasOwn(data.byClinic, c.id))
          .map((c) => [c.name, data.byClinic[c.id]]),
      )}</div>`
    : '<div class="panel pending">Loading report…</div>';
  const table = `<section class="panel entries-panel"><header class="panel-heading entries-head"><div><h2>Consultation entries</h2><p>Search, filter and export your revenue log.</p></div><a class="btn" href="${esc(csv)}">${icon("download")} Export CSV</a></header><div class="table-filters"><label class="search-input">${icon("search")}<span class="sr-only">Patient name</span><input id="search" type="search" maxlength="120" value="${esc(search)}" placeholder="Search patient name" /></label><label><span class="sr-only">Payment method</span><select id="filter-method">${option("", "All methods", filterMethod)}${methodOptions(filterMethod)}</select></label><label class="filter-date">From <input id="date-from" type="date" value="${dateFrom}" min="1900-01-01" max="9998-12-31" /></label><label class="filter-date">To <input id="date-to" type="date" value="${dateTo}" min="1900-01-01" max="9998-12-31" /></label></div><div id="entries-results">${entriesTable(entries)}</div></section>`;
  return `${heading("REVENUE OVERVIEW", "Revenue dashboard", "Track consultation income across your clinics.", clinics.some((c) => !c.archived) ? addButton : "")}${periodControls}${range}${charts}${table}`;
}
