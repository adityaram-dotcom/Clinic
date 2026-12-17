export const methods = [
  "Cash",
  "GPay",
  "PhonePe",
  "Paytm",
  "Card",
  "Bank Transfer",
  "Other",
];
export const zone = "Asia/Kolkata";
const offset = 330 * 60_000;
const day = 86_400_000;
const currency = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});
export const money = (paise) => currency.format(paise / 100);
export const localTime = (date = new Date()) =>
  new Date(+date + offset).toISOString().slice(0, 16);
export const today = () => localTime().slice(0, 10);
export const dateLabel = (date, options) =>
  new Intl.DateTimeFormat("en-IN", { timeZone: zone, ...options }).format(
    new Date(date),
  );

export function validDate(value) {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d\d-\d\d$/.test(value) ||
    value < "1900-01-01" ||
    value > "9998-12-31"
  )
    return false;
  const date = new Date(value);
  return Number.isFinite(+date) && date.toISOString().slice(0, 10) === value;
}

export function consultationTime(value) {
  if (
    typeof value !== "string" ||
    !validDate(value.slice(0, 10)) ||
    !/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)
  )
    return null;
  return new Date(`${value}:00+05:30`).toISOString();
}

export function amountInPaise(value) {
  if (typeof value !== "string" || !/^\d{1,9}(?:\.\d{1,2})?$/.test(value))
    return null;
  const [whole, fraction = ""] = value.split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}

export function periodBounds(anchor, period) {
  const date = new Date(anchor);
  let start = +date;
  let end = start + day;
  if (period === "weekly") {
    start -= ((date.getUTCDay() + 6) % 7) * day;
    end = start + 7 * day;
  } else if (period === "monthly") {
    start = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1);
    end = Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1);
  }
  return {
    start: key(start),
    end: key(end),
    last: key(end - day),
    previous: key(start - day),
    days: Array.from({ length: (end - start) / day }, (_, i) =>
      key(start + i * day),
    ),
  };
}

const key = (ms) => new Date(ms).toISOString().slice(0, 10);
export const midnight = (date) =>
  new Date(+new Date(date) - offset).toISOString();

export function summarize(entries, days) {
  const byDay = Object.fromEntries(days.map((date) => [date, 0]));
  const byMethod = Object.fromEntries(methods.map((method) => [method, 0]));
  const byClinic = {};
  let total = 0;
  for (const row of entries) {
    total += row.amount;
    byMethod[row.method] += row.amount;
    byClinic[row.clinic_id] = (byClinic[row.clinic_id] ?? 0) + row.amount;
    byDay[localTime(new Date(row.occurred_at)).slice(0, 10)] += row.amount;
  }
  return {
    total,
    count: entries.length,
    cash: byMethod.Cash,
    digital: total - byMethod.Cash,
    byDay,
    byMethod,
    byClinic,
  };
}
