import { periodBounds, today, validDate } from "./domain.js";
import {
  authView,
  clinicDialog,
  dashboardView,
  dialogFrame,
  entryDialog,
  esc,
  inviteDialog,
  inviteReady,
  settingsView,
  setupView,
  shell,
  teamView,
  todayView,
} from "./views.js";

const root = document.querySelector("#app");
const modal = document.querySelector("#modal");
const toast = document.querySelector("#toast");
const embedded = window.self !== window.top;
const state = {
  user: null,
  clinics: [],
  currentClinic: "",
  page: "today",
  period: "daily",
  date: today(),
  dateFrom: today(),
  dateTo: today(),
  reportClinic: "",
  search: "",
  filterMethod: "",
  entries: null,
  report: null,
  team: null,
  tablePage: 1,
  connected: false,
};
const initialParams = new URLSearchParams(location.hash.slice(1));
const invitation = initialParams.has("invite")
  ? {
      code: initialParams.get("invite"),
      email: initialParams.get("email") ?? "",
    }
  : null;
if (invitation) history.replaceState(null, "", location.pathname);
let authMode = invitation ? "accept" : "login";
let stream;
let revision = 0;
let timer;
let searchTimer;
let loadError = "";

async function api(path, method = "GET", payload) {
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: {
        "X-Clinic-Ledger": "1",
        ...(payload ? { "Content-Type": "application/json" } : {}),
      },
      body: payload ? JSON.stringify(payload) : undefined,
    });
  } catch {
    throw new Error("Could not connect. Check your connection and try again.");
  }
  const result = await res.json();
  if (!res.ok) {
    if (res.status === 401 && state.user)
      signOut("Your session ended. Please sign in again.");
    throw Object.assign(new Error(result.error), { status: res.status });
  }
  return result;
}

function params(values) {
  return new URLSearchParams(
    Object.entries(values).filter(([, value]) => value !== ""),
  ).toString();
}

function entryParams(all = false) {
  const page = all ? "" : state.tablePage;
  return state.page === "today"
    ? params({ from: today(), to: today(), page })
    : params({
        from: state.dateFrom,
        to: state.dateTo,
        clinic: state.reportClinic,
        method: state.filterMethod,
        search: state.search,
        page,
      });
}

function preferredClinic(id) {
  try {
    return localStorage.getItem(`clinic-ledger:clinic:${id}`);
  } catch {
    return null;
  }
}

function selectClinic(id) {
  state.currentClinic = id;
  try {
    if (id) localStorage.setItem(`clinic-ledger:clinic:${state.user.id}`, id);
  } catch {
    // Embedded browsers can block device storage without blocking the ledger.
  }
}

function alertToast(message) {
  clearTimeout(timer);
  toast.textContent = message;
  toast.hidden = false;
  timer = setTimeout(() => {
    toast.hidden = true;
  }, 4000);
}

function render() {
  if (!state.user) {
    root.innerHTML = authView(authMode, invitation, embedded);
    return;
  }
  const active = document.activeElement;
  const activeId = root.contains(active) ? active.id : "";
  const activePage = root.contains(active) ? active.dataset.page : "";
  const activePeriod = root.contains(active) ? active.dataset.period : "";
  const selection =
    activeId === "search" ? [active.selectionStart, active.selectionEnd] : null;
  const views = {
    today: todayView,
    dashboard: (data) =>
      dashboardView(data, `/api/entries.csv?${entryParams(true)}`),
    settings: settingsView,
    team: teamView,
    setup: (data) => setupView(data.clinics.filter((c) => !c.archived)),
  };
  const error = loadError
    ? `<div class="notice load-error" role="alert">${esc(loadError)} <button class="btn" data-action="retry">Retry</button></div>`
    : "";
  const content = `${error}${views[state.page](state)}`;
  if (root.querySelector(".shell")?.dataset.page === state.page) {
    root.querySelector("#main-content").innerHTML = content;
    updateSync();
  } else {
    root.innerHTML = shell(state, content);
    root.querySelector(".shell").dataset.page = state.page;
  }
  const next = activeId
    ? document.getElementById(activeId)
    : activePage
      ? root.querySelector(`[data-page="${activePage}"]`)
      : activePeriod
        ? root.querySelector(`[data-period="${activePeriod}"]`)
        : null;
  if (next && !modal.open) {
    next.focus({ preventScroll: true });
    if (selection && next.type === "search")
      next.setSelectionRange(...selection);
  }
}

function updateSync() {
  const label = document.querySelector("#sync-label");
  if (label) {
    label.textContent = state.connected ? "Live sync" : "Reconnecting";
    label.closest(".sync").classList.toggle("disconnected", !state.connected);
  }
}

function sync() {
  stream?.close();
  stream = new EventSource("/api/live");
  stream.addEventListener("ready", () => {
    state.connected = true;
    updateSync();
    void load();
  });
  stream.addEventListener("change", () => {
    void load();
  });
  stream.addEventListener("revoked", () =>
    signOut("Your session ended. Please sign in again."),
  );
  stream.onerror = () => {
    state.connected = false;
    updateSync();
    if (stream?.readyState === EventSource.CLOSED && state.user)
      void api("/session")
        .then(sync)
        .catch(() => {});
  };
}

async function load({ first = false } = {}) {
  if (!state.user) return;
  const id = ++revision;
  const page = state.page;
  const livePage = page === "dashboard" || page === "today";
  if (livePage)
    root.querySelector("#main-content")?.setAttribute("aria-busy", "true");
  const reportParams =
    page === "today"
      ? params({ date: today() })
      : params({
          date: state.date,
          period: state.period,
          clinic: state.reportClinic,
        });
  try {
    const [clinics, report, entries, team] = await Promise.all([
      api("/clinics"),
      livePage ? api(`/report?${reportParams}`) : null,
      livePage ? api(`/entries?${entryParams()}`) : null,
      page === "team" ? api("/team") : null,
    ]);
    if (id !== revision || !state.user) return;
    Object.assign(state, { clinics: clinics.clinics, report, entries, team });
    if (entries) state.tablePage = entries.page;
    const active = state.clinics.filter((c) => !c.archived);
    const saved = preferredClinic(state.user.id);
    if (!active.some((c) => c.id === state.currentClinic))
      state.currentClinic =
        active.find((c) => c.id === saved)?.id ?? active[0]?.id ?? "";
    if (first && !state.clinics.length && state.user.role === "owner")
      state.page = "setup";
    loadError = "";
    render();
  } catch (error) {
    if (id !== revision || !state.user) return;
    loadError = error.message;
    render();
  } finally {
    if (id === revision)
      root.querySelector("#main-content")?.removeAttribute("aria-busy");
  }
}

async function signIn(user) {
  const day = today();
  Object.assign(state, {
    user,
    clinics: [],
    currentClinic: "",
    page: "today",
    period: "daily",
    date: day,
    dateFrom: day,
    dateTo: day,
    reportClinic: "",
    search: "",
    filterMethod: "",
    entries: null,
    report: null,
    team: null,
    tablePage: 1,
  });
  loadError = "";
  render();
  await load({ first: true });
  if (state.user) sync();
}

function signOut(message) {
  revision++;
  stream?.close();
  stream = undefined;
  state.user = null;
  state.connected = false;
  modal.close();
  authMode = invitation ? "accept" : "login";
  render();
  if (message) alertToast(message);
}

function showDialog(html) {
  modal.innerHTML = html;
  if (!modal.open) modal.showModal();
  modal.querySelector("[autofocus], input")?.focus();
}

function confirmAction(title, description, label, kind, id) {
  showDialog(
    dialogFrame(
      title,
      description,
      `<form data-form="confirm" data-kind="${kind}" data-id="${id}" class="dialog-form"><p class="error" role="alert" hidden></p><div class="dialog-foot"><button class="btn" type="button" data-action="close" autofocus>Cancel</button><button class="btn ${kind === "restore" ? "primary" : "danger"}" type="submit">${label}</button></div></form>`,
    ),
  );
}

function viewPage(page) {
  clearTimeout(searchTimer);
  revision++;
  Object.assign(state, { page, report: null, entries: null, tablePage: 1 });
  loadError = "";
  render();
  window.scrollTo(0, 0);
  void load();
}

function periodChange(date, period = state.period) {
  if (!validDate(date)) return;
  const bounds = periodBounds(date, period);
  Object.assign(state, {
    date,
    period,
    dateFrom: bounds.start,
    dateTo: bounds.last,
    tablePage: 1,
  });
  void load();
}

document.addEventListener("click", async (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  const { action, auth, page, period, id, email } = button.dataset;
  if (auth) {
    authMode = auth;
    loadError = "";
    render();
    return;
  }
  if (page && page !== state.page) {
    viewPage(page);
    return;
  }
  if (period && period !== state.period) {
    for (const item of root.querySelectorAll("[data-period]"))
      item.setAttribute("aria-pressed", String(item.dataset.period === period));
    periodChange(state.date, period);
    return;
  }
  const clinic = state.clinics.find((c) => c.id === id);
  const entry = state.entries?.rows.find((e) => e.id === id);
  switch (action) {
    case "entry":
      showDialog(entryDialog(state));
      break;
    case "edit-entry":
      if (entry) showDialog(entryDialog(state, entry));
      break;
    case "delete-entry":
      if (entry)
        confirmAction(
          "Delete this entry?",
          `The consultation for ${esc(entry.patient)} will be permanently removed from your totals.`,
          "Delete entry",
          "delete-entry",
          id,
        );
      break;
    case "clinic":
      showDialog(clinicDialog());
      break;
    case "edit-clinic":
      if (clinic) showDialog(clinicDialog(clinic));
      break;
    case "archive":
      if (clinic)
        confirmAction(
          clinic.archived ? "Restore this clinic?" : "Archive this clinic?",
          clinic.archived
            ? "You can use this clinic for new consultations again."
            : "The clinic will be hidden from new entries, but existing entries and reports will be kept.",
          clinic.archived ? "Restore clinic" : "Archive clinic",
          clinic.archived ? "restore" : "archive",
          id,
        );
      break;
    case "finish-setup":
      viewPage("today");
      break;
    case "invite":
    case "reinvite":
      showDialog(inviteDialog(email));
      break;
    case "remove":
      confirmAction(
        "Remove staff access?",
        "This member will be signed out across their devices. Their past entries will be kept.",
        "Remove access",
        "remove",
        id,
      );
      break;
    case "cancel-invite":
      confirmAction(
        "Cancel this invitation?",
        "The existing invite link will no longer work.",
        "Cancel invite",
        "cancel-invite",
        id,
      );
      break;
    case "copy": {
      const input = document.querySelector("#invite-link");
      try {
        await navigator.clipboard.writeText(input.value);
        alertToast("Invitation link copied.");
      } catch {
        input.select();
        alertToast("Link selected. Copy it to share the invitation.");
      }
      break;
    }
    case "close":
      modal.close();
      break;
    case "period-prev":
      periodChange(periodBounds(state.date, state.period).previous);
      break;
    case "period-next":
      periodChange(periodBounds(state.date, state.period).end);
      break;
    case "page-back":
      state.tablePage--;
      void load();
      break;
    case "page-next":
      state.tablePage++;
      void load();
      break;
    case "retry":
      void load();
      break;
    case "logout": {
      button.disabled = true;
      try {
        await api("/logout", "POST");
        signOut("You’ve signed out.");
      } catch (error) {
        alertToast(error.message);
        button.disabled = false;
      }
      break;
    }
  }
});

document.addEventListener("change", ({ target }) => {
  if (target.id === "current-clinic") {
    selectClinic(target.value);
    return;
  }
  if (target.id === "report-date" && target.checkValidity()) {
    periodChange(target.value);
    return;
  }
  const controls = {
    "report-clinic": "reportClinic",
    "filter-method": "filterMethod",
    "date-from": "dateFrom",
    "date-to": "dateTo",
  };
  if (!controls[target.id] || !target.checkValidity()) return;
  const proposed = { ...state, [controls[target.id]]: target.value };
  if (
    proposed.dateFrom &&
    proposed.dateTo &&
    proposed.dateFrom > proposed.dateTo
  ) {
    alertToast("The start date must be on or before the end date.");
    target.value = state[controls[target.id]];
    return;
  }
  state[controls[target.id]] = target.value;
  state.tablePage = 1;
  void load();
});

document.addEventListener("input", ({ target }) => {
  if (target.id !== "search") return;
  state.search = target.value;
  state.tablePage = 1;
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    if (state.page === "dashboard") void load();
  }, 220);
});

document.addEventListener("submit", async (event) => {
  const form = event.target;
  const { form: mode, kind, id } = form.dataset;
  if (!mode) return;
  event.preventDefault();
  const submit = form.querySelector('[type="submit"]');
  if (submit.disabled) return;
  submit.disabled = true;
  const original = submit.innerHTML;
  submit.textContent = "Please wait…";
  const errorBox = form.querySelector(".error");
  errorBox.hidden = true;
  const data = Object.fromEntries(new FormData(form));
  try {
    if (["login", "signup", "accept"].includes(mode)) {
      await api(`/${mode}`, "POST", data);
      let session;
      try {
        session = await api("/session");
      } catch (error) {
        if (error.status !== 401) throw error;
        const nextStep = embedded
          ? 'Use "Open sign-in in a new tab" and try again.'
          : "Allow cookies for this site, then sign in again.";
        const message =
          mode === "login"
            ? "Your browser didn’t keep the sign-in session."
            : "Your account is ready, but your browser didn’t keep the sign-in session.";
        throw new Error(`${message} ${nextStep}`);
      }
      await signIn(session.user);
      return;
    }
    if (mode === "entry") {
      await api(
        id ? `/entries/${id}` : "/entries",
        id ? "PATCH" : "POST",
        data,
      );
      if (!id && state.clinics.some((c) => c.id === data.clinic && !c.archived))
        selectClinic(data.clinic);
      alertToast(id ? "Consultation updated." : "Consultation saved.");
    } else if (mode === "clinic") {
      await api(
        id ? `/clinics/${id}` : "/clinics",
        id ? "PATCH" : "POST",
        data,
      );
      alertToast(id ? "Clinic details updated." : "Clinic added.");
    } else if (mode === "invite") {
      const invite = await api("/invites", "POST", data);
      const link = new URL(location.pathname, location.origin);
      link.hash = params({ invite: invite.code, email: invite.email });
      showDialog(inviteReady(link.href, invite.email, invite.code));
      await load();
      return;
    } else if (mode === "confirm") {
      const paths = {
        "delete-entry": `/entries/${id}`,
        remove: `/team/${id}`,
        "cancel-invite": `/invites/${id}`,
      };
      if (kind === "archive" || kind === "restore") {
        await api(`/clinics/${id}`, "PATCH", { archived: kind === "archive" });
        alertToast(
          kind === "archive" ? "Clinic archived." : "Clinic restored.",
        );
      } else {
        await api(paths[kind], "DELETE");
        alertToast(
          {
            "delete-entry": "Entry deleted.",
            remove: "Staff access removed.",
            "cancel-invite": "Invitation cancelled.",
          }[kind],
        );
      }
    }
    modal.close();
    await load();
  } catch (error) {
    errorBox.textContent = error.message;
    errorBox.hidden = false;
  } finally {
    submit.innerHTML = original;
    submit.disabled = false;
  }
});

document.addEventListener("visibilitychange", () => {
  if (!document.hidden && state.user) void load();
});

try {
  const result = await api("/session");
  await signIn(result.user);
  if (invitation)
    alertToast("Sign out of this account to accept the staff invitation.");
} catch (error) {
  render();
  if (error.message.startsWith("Could not connect")) alertToast(error.message);
}
