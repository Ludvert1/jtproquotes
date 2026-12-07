/* ============================================================
   S-I-Quotespro — /api/contact
   The public contact form on s-i-quotespro.com. Emails the message to
   S-I-Quotespro support (WEB3FORMS_KEYS). No sign-in needed, so the
   input is length-limited, and a hidden "website" field catches bots.
============================================================ */
const { bad, parseBody, sendEmail, createDocAsServer } = require("./_lib");
const { withMonitor, alertOwner } = require("./_monitor");

const seen = new Map(); // ip -> [timestamps] (best effort, per instance)

/* GET (also /api/reviews): the published reviews shown on the website. */
let cachedReviews = null;
async function publishedReviews(res) {
  res.setHeader("Cache-Control", "public, max-age=300");
  if (cachedReviews && Date.now() - cachedReviews.at < 5 * 60e3) return res.status(200).json(cachedReviews.body);
  const { listDocsAsServer } = require("./_lib");
  let list = [];
  try { list = (await listDocsAsServer("reviews")).filter((r) => r && r.status === "published"); } catch (e) { console.error("[reviews]", e.message); }
  list.sort((a, b) => String(b.at).localeCompare(String(a.at)));
  const avg = list.length ? Math.round((list.reduce((n, r) => n + Number(r.rating || 0), 0) / list.length) * 10) / 10 : 0;
  const body = { count: list.length, average: avg, reviews: list.slice(0, 24).map((r) => ({ rating: r.rating, text: r.text, name: r.name, company: r.company, city: r.city, at: String(r.at || "").slice(0, 10) })) };
  cachedReviews = { at: Date.now(), body };
  return res.status(200).json(body);
}

/* ---------- /api/book: free-estimate booking for jtproconstruction.com ----------
   GET  → the open times for the next two weeks.
   POST { slot, name, phone, email, city, service, details } → books one time.
   A slot is a Firestore document named after the time, so the same time can
   never be booked twice (Firestore refuses the second create). */
const cal = require("./_calendar");
function bookCors(req, res) {
  const o = String(req.headers.origin || "");
  if (/^https:\/\/((www\.)?jtproconstruction\.com|[\w-]+\.vercel\.app)$/.test(o) || /^http:\/\/localhost(:\d+)?$/.test(o)) {
    res.setHeader("Access-Control-Allow-Origin", o);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  }
}
async function openSlots() {
  const all = cal.candidateSlots();
  if (!all.length) return [];
  const { queryAsServer } = require("./_lib");
  const days = [...new Set(all.map((x) => x.date))];
  const tMin = all[0].start, tMax = new Date(new Date(all[all.length - 1].start).getTime() + 2 * 36e5).toISOString();
  // Deleting (or moving) the event in Google Calendar cancels the booking and frees its time.
  const events = await cal.liveEvents(tMin, tMax);
  const taken = {};
  await Promise.all(days.map(async (d) => {
    taken[d] = (await queryAsServer("estimateBookings", { date: d }).catch(() => [])).filter((b) => !cal.isReleased(b, events)).map((b) => b.slot);
  }));
  // Busy times on the calendars (a deleted booking event is no longer busy).
  const busy = await cal.busyRanges(tMin, tMax);
  return all.filter((x) => {
    if ((taken[x.date] || []).length >= cal.MAX_PER_DAY) return false;
    if ((taken[x.date] || []).includes(x.id)) return false;
    const s = new Date(x.start).getTime(), e = s + cal.APPOINTMENT_MIN * 60e3;
    return !busy.some(([bs, be]) => bs < e && be > s);
  }).map((x) => ({ slot: x.id, label: x.label, start: x.start }));
}
async function bookingHandler(req, res) {
  bookCors(req, res);
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method === "GET") {
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).json({ slots: await openSlots() });
  }
  if (req.method !== "POST") return bad(res, 405, "GET or POST only.");
  const b = parseBody(req);
  if (!b) return bad(res, 400, "Missing booking.");
  if (b.botcheck || b.website) return res.status(200).json({ ok: true });
  const s = (v, n) => String(v || "").trim().slice(0, n);
  const name = s(b.name, 100), phone = s(b.phone, 40), email = s(b.email, 160), city = s(b.city, 120), service = s(b.service, 120), details = s(b.details, 2000), slot = s(b.slot, 20);
  if (!name || !phone || !city) return bad(res, 400, "Please add your name, phone and project city.");
  const open = await openSlots();
  const pick = open.find((x) => x.slot === slot);
  if (!pick) return bad(res, 409, "That time was just taken. Please pick another one.");
  const booking = { slot, date: slot.slice(0, 10), start: pick.start, label: pick.label, name, phone, email, city, service, details, status: "booked", at: new Date().toISOString(), ip: String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() };
  try { await createDocAsServer("estimateBookings", slot, booking); }
  catch (e) {
    if (/\(409\)/.test(e.message)) {
      // The time showed as open, so the old booking there was cancelled: replace it.
      const { getDocAsServer, setDocAsServer } = require("./_lib");
      const old = await getDocAsServer("estimateBookings/" + slot).catch(() => null);
      const events = await cal.liveEvents(new Date(Date.now() - 864e5).toISOString(), new Date(Date.now() + 30 * 864e5).toISOString());
      if (!cal.isReleased(old, events)) return bad(res, 409, "That time was just taken. Please pick another one.");
      try { await setDocAsServer("estimateBookings/" + slot, booking); }
      catch (e2) { console.error("[book] rebook:", e2.message); return bad(res, 503, "Couldn't book right now. Please call or text 713-835-8245."); }
    } else {
    console.error("[book] save:", e.message);
    return bad(res, 503, "Couldn't book right now. Please call or text 713-835-8245.");
    }
  }
  let onCalendar = false;
  try {
    const eventId = await cal.addEvent(booking);
    onCalendar = true;
    const { setDocAsServer } = require("./_lib");
    await setDocAsServer("estimateBookings/" + slot, Object.assign({}, booking, { calendarEventId: eventId }));
  } catch (e) { console.error("[book] calendar:", e.message); }
  try {
    await alertOwner("Estimate booked: " + name + " · " + pick.label,
      `${name} booked a free estimate for ${pick.label}.\nPhone: ${phone}\nEmail: ${email || "-"}\nCity/ZIP: ${city}\nService: ${service || "-"}\n\n${details}` + (onCalendar ? "" : "\n\n⚠ It could NOT be added to Google Calendar — add it by hand and check the calendar sharing."), "/app");
  } catch (e) { console.error("[book] alert:", e.message); }
  return res.status(200).json({ ok: true, label: pick.label, onCalendar });
}

const handler = async (req, res) => {
  if (String(req.url || "").includes("book=1")) return bookingHandler(req, res);
  if (req.method === "GET") return publishedReviews(res);
  if (req.method !== "POST") return bad(res, 405, "POST only.");
  const b = parseBody(req);
  if (!b) return bad(res, 400, "Missing message.");
  if (b.website) return res.status(200).json({ ok: true }); // bot filled the hidden field
  const s = (v, n) => String(v || "").trim().slice(0, n);
  const name = s(b.name, 100), email = s(b.email, 160), phone = s(b.phone, 40), company = s(b.company, 120), topic = s(b.topic, 80), message = s(b.message, 3000);
  if (!name || !/^\S+@\S+\.\S+$/.test(email) || message.length < 5) return bad(res, 400, "Add your name, a valid email and a short message.");

  const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "?";
  const now = Date.now();
  const recent = (seen.get(ip) || []).filter((t) => now - t < 10 * 60e3);
  if (recent.length >= 5) return bad(res, 429, "Too many messages. Please call or email instead.");
  recent.push(now); seen.set(ip, recent);

  const text = `From: ${name}${company ? " (" + company + ")" : ""}\nEmail: ${email}\nPhone: ${phone || "-"}\nTopic: ${topic || "-"}\n\n${message}`;
  /* The message is saved first, so it is never lost even if email is down.
     Then the owner gets a phone alert (and an email when email works). */
  let saved = false;
  try {
    await createDocAsServer("contactMessages", "m" + now.toString(36) + Math.random().toString(36).slice(2, 6), { name, email, phone, company, topic, message, at: new Date(now).toISOString(), ip });
    saved = true;
  } catch (e) { console.error("[contact] save:", e.message); }
  let alerted = 0;
  try { const a = await alertOwner("Website message from " + name, text, "/app?admin"); alerted = ((a && a.push) || 0) + ((a && a.email) || 0); } catch (e) { console.error("[contact] alert:", e.message); }
  if (!saved && !alerted) return bad(res, 503, "Couldn't send right now.");
  return res.status(200).json({ ok: true });
};

module.exports = withMonitor("contact", handler);
