/* ============================================================
   JTProconstruction — free-estimate booking (used by /api/book)

   Homeowners pick a time on jtproconstruction.com. Rules:
     · Monday to Saturday, 7 AM to 6 PM Central. No online booking on Sunday.
     · 1-hour estimates that start every 2 hours (7, 9, 11, 1, 3, 5), so
       there's always at least an hour between appointments.
     · At most MAX_PER_DAY estimates a day.
     · Each time can be taken once: the booking is a Firestore document
       named after the slot, and Firestore refuses a second one.
     · Times that are busy on Joel's Google Calendar aren't offered.
     · Every booking is added to that Google Calendar with reminders.

   Environment (Vercel):
     GOOGLE_CALENDAR_ID   the calendar to use (default ludvert@gmail.com).
   One-time setup: in Google Calendar → Settings → that calendar → "Share
   with specific people", add the service account's client_email (from
   FIREBASE_SERVICE_ACCOUNT) with "Make changes to events".
============================================================ */
const crypto = require("crypto");

const TZ = "America/Chicago";
const SLOT_HOURS = [7, 9, 11, 13, 15, 17];
const APPOINTMENT_MIN = 60;
const MAX_PER_DAY = 4;
const OPEN_DAYS = [1, 2, 3, 4, 5, 6]; // Mon–Sat (0 = Sunday)
const DAYS_AHEAD = 14;
const MIN_NOTICE_H = 12;
const calendarId = () => process.env.GOOGLE_CALENDAR_ID || "ludvert@gmail.com";

/* "-06:00" or "-05:00" for a given Central date (handles daylight saving). */
function offsetFor(dateStr) {
  const probe = new Date(dateStr + "T12:00:00Z");
  const name = new Intl.DateTimeFormat("en-US", { timeZone: TZ, timeZoneName: "longOffset" })
    .formatToParts(probe).find((p) => p.type === "timeZoneName").value; // "GMT-06:00"
  return name.replace("GMT", "") || "+00:00";
}
const slotStart = (date, hour) => new Date(date + "T" + String(hour).padStart(2, "0") + ":00:00" + offsetFor(date));
const slotId = (date, hour) => date + "_" + String(hour).padStart(2, "0");

function centralDateParts(d) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", weekday: "short" })
    .formatToParts(d).map((x) => [x.type, x.value]));
  return { date: p.year + "-" + p.month + "-" + p.day, weekday: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday) };
}

function label(date, hour) {
  const d = slotStart(date, hour);
  return new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(d);
}

/* Every candidate slot in the booking window, before checking what's taken. */
function candidateSlots(now) {
  now = now || Date.now();
  const out = [];
  for (let i = 0; i <= DAYS_AHEAD; i++) {
    const { date, weekday } = centralDateParts(new Date(now + i * 864e5));
    if (!OPEN_DAYS.includes(weekday)) continue;
    for (const h of SLOT_HOURS) {
      const start = slotStart(date, h);
      if (start.getTime() - now < MIN_NOTICE_H * 36e5) continue;
      out.push({ id: slotId(date, h), date, hour: h, start: start.toISOString(), label: label(date, h) });
    }
  }
  return out;
}

/* ---------- Google Calendar, signed in as the service account ---------- */
const b64url = (buf) => Buffer.from(buf).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
let cached = null;
async function calendarToken() {
  if (cached && cached.exp > Date.now() + 60000) return cached.token;
  const sa = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT || "{}");
  if (!sa.client_email || !sa.private_key) throw new Error("FIREBASE_SERVICE_ACCOUNT is not set.");
  const now = Math.floor(Date.now() / 1000);
  const unsigned = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" })) + "." + b64url(JSON.stringify({
    iss: sa.client_email, scope: "https://www.googleapis.com/auth/calendar",
    aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600,
  }));
  const sig = crypto.createSign("RSA-SHA256").update(unsigned).sign(String(sa.private_key).replace(/\\n/g, "\n"));
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=" + encodeURIComponent(unsigned + "." + b64url(sig)),
  });
  if (!r.ok) throw new Error("Google rejected the calendar sign-in (" + r.status + ").");
  const d = await r.json();
  cached = { token: d.access_token, exp: Date.now() + (d.expires_in || 3600) * 1000 };
  return cached.token;
}

/* Busy ranges on the calendar. If the calendar isn't shared yet, returns
   [] (bookings still can't collide with each other). */
async function busyRanges(timeMin, timeMax) {
  try {
    const token = await calendarToken();
    const r = await fetch("https://www.googleapis.com/calendar/v3/freeBusy", {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
      body: JSON.stringify({ timeMin, timeMax, timeZone: TZ, items: [{ id: calendarId() }] }),
    });
    if (!r.ok) { console.error("[book] freeBusy", r.status); return []; }
    const d = await r.json();
    const cal = d.calendars && d.calendars[calendarId()];
    if (!cal || cal.errors) { console.error("[book] calendar not readable yet:", JSON.stringify(cal && cal.errors)); return []; }
    return (cal.busy || []).map((b) => [new Date(b.start).getTime(), new Date(b.end).getTime()]);
  } catch (e) { console.error("[book] freeBusy:", e.message); return []; }
}

async function addEvent(b) {
  const token = await calendarToken();
  const start = new Date(b.start), end = new Date(start.getTime() + APPOINTMENT_MIN * 60e3);
  const r = await fetch("https://www.googleapis.com/calendar/v3/calendars/" + encodeURIComponent(calendarId()) + "/events", {
    method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
    body: JSON.stringify({
      summary: "Free estimate: " + b.name + (b.service ? " (" + b.service + ")" : ""),
      location: b.city,
      description: ["Phone: " + b.phone, b.email ? "Email: " + b.email : "", b.service ? "Service: " + b.service : "", b.details ? "Details: " + b.details : "", "", "Booked on jtproconstruction.com"].filter((x) => x !== "").join("\n"),
      start: { dateTime: start.toISOString(), timeZone: TZ },
      end: { dateTime: end.toISOString(), timeZone: TZ },
      reminders: { useDefault: false, overrides: [{ method: "popup", minutes: 60 }, { method: "popup", minutes: 24 * 60 }, { method: "email", minutes: 24 * 60 }] },
    }),
  });
  if (!r.ok) throw new Error("Google Calendar refused the event (" + r.status + ") " + (await r.text().catch(() => "")).slice(0, 200));
  return (await r.json()).id;
}

module.exports = { TZ, SLOT_HOURS, APPOINTMENT_MIN, MAX_PER_DAY, candidateSlots, busyRanges, addEvent, label };
