const { useState, useEffect, useMemo, useRef } = React;

/* ================= JTProQuotes =================
   Quote platform for JTProconstruction LLC
   Navy & gold brand · crew-based pricing · owner review
================================================== */

const BRAND = {
  navy: "#0B1F3A", navyMid: "#13294B", navySoft: "#1D3A66",
  gold: "#C9A227", goldBright: "#E3B93C",
  paper: "#F7F5F0", line: "#D9D4C8",
  ink: "#1C2733", sub: "#5B6B7C",
  green: "#1E7F4F", amber: "#B07D10", red: "#B3372E",
};

/* The company whose quotes these are. JTProconstruction's details are the
   defaults for its own workspace; every other company that signs up fills
   in its own profile (Settings → Company profile), and applyBrand() swaps
   it in as soon as their settings load. */
const JTPRO_COMPANY = {
  name: "JTProconstruction LLC",
  tag: "Licensed & Insured · Residential & Commercial",
  area: "New Caney, TX · Serving Texas & Nevada",
  cities: "Houston · Austin · Dallas · San Antonio · Corpus Christi · Nevada",
  phone: "(713) 835-8245",
  email: "info@jtproconstruction.com",
  site: "jtproconstruction.com",
  short: "JTPro",
  signer: "Joel",
  initials: "JT",
  logo: "",
};
const BLANK_COMPANY = { name: "Your Company", tag: "Licensed & Insured", area: "", cities: "", phone: "", email: "", site: "", short: "", signer: "", initials: "", logo: "" };
let COMPANY = Object.assign({}, JTPRO_COMPANY);
function LangSwitch({ dark }) {
  return (
    <span style={{ display: "inline-flex", gap: 2, fontSize: 12, fontWeight: 700, verticalAlign: "middle" }}>
      {["en", "es"].map((l) => (
        <button key={l} type="button" onClick={() => LANG !== l && setLang(l)} aria-label={l === "en" ? "English" : "Español"}
          style={{ background: LANG === l ? BRAND.gold : "transparent", color: LANG === l ? BRAND.navy : (dark ? "#8FA0B8" : BRAND.sub), border: "1px solid " + (dark ? "#8FA0B8" : BRAND.line), borderRadius: 6, padding: "3px 8px", cursor: "pointer" }}>{l.toUpperCase()}</button>
      ))}
    </span>
  );
}
const randomKey = () => { const a = new Uint8Array(18); crypto.getRandomValues(a); return Array.from(a, (b) => "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789"[b % 56]).join(""); };
const initialsOf = (name) => String(name || "").replace(/\b(LLC|INC|CO|CORP|LTD)\b\.?/gi, "").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "Q";
/* Profile fields saved in settings override the defaults. */
function applyBrand(settings, isDefaultCompany) {
  const base = isDefaultCompany ? JTPRO_COMPANY : BLANK_COMPANY;
  const p = (settings && settings.profile) || {};
  const pick = (k) => (typeof p[k] === "string" && p[k].trim() ? p[k].trim() : base[k]);
  const name = pick("name");
  COMPANY = {
    name, tag: pick("tag"), area: pick("area"), cities: pick("cities"), phone: pick("phone"), email: pick("email"), site: pick("site"),
    short: pick("short") || name.replace(/,?\s+(LLC|L\.L\.C\.|Inc\.?|Co\.?|Corp\.?|Ltd\.?)$/i, ""), signer: pick("signer"), logo: pick("logo"),
    initials: (isDefaultCompany && !p.name) ? JTPRO_COMPANY.initials : initialsOf(name),
  };
}

const CATEGORIES = [
  "Flooring", "Painting", "Drywall", "Kitchen Remodel", "Bath Remodel",
  "Exterior / Siding", "Concrete", "Covered Structure / Patio",
  "Fencing", "Roofing Repair", "Plumbing Repair", "Electrical (minor)",
  "Water Damage Restoration", "General Repair",
  "Holiday Lighting", "Room & Home Arranging", "Cleaning", "Moving",
  "Other",
];

/* Service jobs (not construction): most of the standard construction
   exclusions don't apply, so picking one of these unticks them and adds a
   few lines that do. Only "client-supplied materials" stays ticked. */
const SERVICE_EXCLUSIONS = {
  "Holiday Lighting": [
    "Taking the lights down after the season (quoted separately)",
    "Repairs to outlets, wiring, gutters, or roofing found during install",
  ],
  "Room & Home Arranging": [
    "Mounting TVs or wall items over 50 lbs",
    "Buying new furniture, décor, or storage products",
  ],
  "Cleaning": [
    "Inside of oven/refrigerator, interior windows above first floor, and carpet shampooing unless listed",
    "Biohazard, mold, or pest cleanup",
  ],
  "Moving": [
    "Pianos, safes, and single items over 300 lbs unless listed",
    "Damage to items boxed by the client, and contents of boxes not packed by our crew",
  ],
};
const KEEP_FOR_SERVICE = "Defects or delays arising from client-supplied materials";
const exclusionsFor = (cat, current) => {
  const base = (current || buildExclusions()).filter((e) => !e.service);
  if (!SERVICE_EXCLUSIONS[cat]) return base.map((e) => Object.assign({}, e, { on: true }));
  return base.map((e) => Object.assign({}, e, { on: e.text === KEEP_FOR_SERVICE || e.text === SIQ_ES[KEEP_FOR_SERVICE] }))
    .concat(SERVICE_EXCLUSIONS[cat].map((t) => ({ id: uid(), text: t, on: true, service: true })));
};

/* SCOPE_TEMPLATES and STANDARD_EXCLUSIONS live in src/scope-templates.js,
   shared with the server. build.js inlines that file above this one. */

const buildScope = (cat, q) => (cat === "Holiday Lighting" && q
  ? holidayScope(q.holidayStories || "1", q.holidayCoverage || "all")
  : (SCOPE_TEMPLATES[cat] || SCOPE_TEMPLATES["Other"])).map((t) => ({ id: uid(), text: t, on: true }));
const holidayTitle = (st, cov) => "Holiday lights — " + (HOLIDAY_STORIES[st] || HOLIDAY_STORIES["1"]) + ", " + (HOLIDAY_COVERAGE[cov] || HOLIDAY_COVERAGE.all).toLowerCase();
const buildExclusions = () => STANDARD_EXCLUSIONS.map((t) => ({ id: uid(), text: t, on: true }));
/* Scope and exclusion lines are stored as plain text on the quote. Standard
   (unedited) lines are swapped between English and Spanish with the catalog;
   anything the contractor typed is left exactly as written. */
let SIQ_EN_REV = null;
const L10N = (items, lang) => {
  if (!SIQ_EN_REV) { SIQ_EN_REV = {}; Object.keys(SIQ_ES).forEach((k) => { SIQ_EN_REV[SIQ_ES[k]] = k; }); }
  return (items || []).map((it) => { const en = SIQ_EN_REV[it.text] || it.text; const txt = lang === "es" ? (SIQ_ES[en] || it.text) : en; return txt === it.text ? it : Object.assign({}, it, { text: txt }); });
};

const STATUS = {
  draft:    { label: t("Draft"), color: BRAND.sub, bg: "#ECEEF1" },
  pending:  { label: t("Pending review"), color: BRAND.amber,  bg: "#FBF3DE" },
  changes:  { label: t("Changes requested"), color: BRAND.red, bg: "#F9E5E3" },
  approved: { label: t("Approved"), color: BRAND.green, bg: "#E2F2E9" },
  sent:     { label: t("Sent to client"), color: BRAND.navySoft, bg: "#E4EBF6" },
  negotiating: { label: t("In negotiation"), color: BRAND.gold, bg: "#F6EDD4" },
  won:      { label: t("Won"), color: BRAND.green, bg: "#D7EEDF" },
  lost:     { label: t("Declined"), color: BRAND.sub, bg: "#ECEEF1" },
  void:     { label: t("Void"), color: "#7A6A55", bg: "#EDE7DC" },
};

/* Voided quotes are ignored by every money figure and can never be printed,
   but the record stays so there is always proof of what was quoted. */
const isVoid = (q) => q && q.status === "void";

/* ---------- outcomes ----------
   A quote is open once it has left the associate's hands and before the
   client has decided. Everything here counts toward pipeline. */
const OPEN_STATUSES = ["pending", "approved", "sent", "negotiating"];
const DECIDED_STATUSES = ["won", "lost"];
const isDecided = (q) => !!q && DECIDED_STATUSES.includes(q.status);

/* What a won job is actually worth. If the price moved during negotiation and
   the final figure was recorded, that is the real number — the quoted total
   is only what we asked for, not what we agreed to. */
/* Change orders the client approved add to (or credit) the job total. */
const coTotal = (q) => (q && Array.isArray(q.changeOrders) ? q.changeOrders : []).filter((c) => c.status === "approved").reduce((n, c) => n + (Number(c.amount) || 0), 0);
const wonValue = (q, settings) =>
  (typeof q.finalAmount === "number" && isFinite(q.finalAmount) && q.finalAmount >= 0
    ? q.finalAmount
    : computeQuote(q, settings).total) + coTotal(q);

/* Booked revenue belongs to the period the client signed, not the period the
   quote was written — a June quote signed in September is September money.
   Records made before outcome dates existed fall back to the quote date. */
const decidedDate = (q) => (q && q.decidedAt) || (q && q.createdAt);

/* ---------- follow-up reminders (Scout) ----------
   A quote that has gone out and not been decided gets a nudge after 2 days,
   then 5, then 10 more. Nothing is sent to the customer automatically: the
   contractor taps Text or Email and the drafted message opens ready to send. */
const FOLLOW_GAPS = [2, 5, 10];
const DAY_MS = 86400000;
function sentAtOf(q) {
  const lab = STATUS.sent.label;
  const h = (q.history || []).filter((x) => x && x.action === lab);
  return (h.length && h[h.length - 1].at) || q.updatedAt || q.createdAt;
}
function followUpInfo(q, now) {
  if (!q || !["sent", "negotiating"].includes(q.status) || q.followStop) return null;
  const done = q.followUps || [];
  if (done.length >= FOLLOW_GAPS.length) return null;
  const last = (done.length && done[done.length - 1].at) || sentAtOf(q);
  const t = new Date(last).getTime();
  if (!t) return null;
  const snooze = q.followSnooze ? new Date(q.followSnooze).getTime() : 0;
  const dueAt = Math.max(t + FOLLOW_GAPS[done.length] * DAY_MS, snooze || 0);
  if (dueAt > (now || Date.now())) return null;
  return { stage: done.length + 1, daysSince: Math.floor(((now || Date.now()) - new Date(sentAtOf(q)).getTime()) / DAY_MS) };
}
function followUpText(q, stage, total) {
  const first = String(q.clientName || "").trim().split(/\s+/)[0];
  const hi = "Hi" + (first ? " " + first : "") + ", ";
  const job = q.jobTitle ? " for " + q.jobTitle : "";
  const me = COMPANY.signer || COMPANY.name;
  if (stage === 1) return hi + "this is " + me + " with " + COMPANY.name + ". I wanted to make sure you received the quote" + job + " (" + money(total) + "). Happy to answer any questions or adjust anything. Would you like to move forward? Thank you, " + me;
  if (stage === 2) return hi + "just checking in on the quote" + job + ". If the price or scope needs changing, tell me and I will see what I can do. I can also hold a spot on the schedule for you. Thank you, " + me + ", " + COMPANY.name;
  return hi + "I don't want to keep bothering you, so this is my last check-in on the quote" + job + ". If you still want it done, reply here and I will get it scheduled. If you've gone another way, no hard feelings. Thank you, " + me + ", " + COMPANY.name;
}

/* ---------- roles ---------- */
const ROLE_LABEL = { owner: "Owner", assistant: "Assistant", associate: "Associate" };
const roleOf = (u) => (u && u.role) || "associate";
const canManage = (u) => roleOf(u) === "owner" || roleOf(u) === "assistant";
const isOwnerRole = (u) => roleOf(u) === "owner";

/* ---------- helpers ---------- */
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
const hashPin = (s) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return "h" + h.toString(36); };
const money = (n) => (isNaN(n) ? "$0.00" : n.toLocaleString("en-US", { style: "currency", currency: "USD" }));
const fmtDate = (iso) => new Date(iso).toLocaleDateString(LANG === "es" ? "es-US" : "en-US", { month: "short", day: "numeric", year: "numeric" });

/* ---------- config ----------
   Firebase settings live in config.js so you can edit them without
   rebuilding the app. Leave apiKey blank to run in offline
   single-device mode (localStorage). */
const FIREBASE_CONFIG = (window.JTPQ_CONFIG && window.JTPQ_CONFIG.firebase) || {};
const OWNER_EMAIL = (window.JTPQ_CONFIG && window.JTPQ_CONFIG.ownerEmail) || "info@jtproconstruction.com";

const CLOUD = !!FIREBASE_CONFIG.apiKey;
let fbAuth = null, db = null, fbStorage = null;
let cloudInitError = null;
if (CLOUD) {
  try {
    firebase.initializeApp(FIREBASE_CONFIG);
    fbAuth = firebase.auth();
    db = firebase.firestore();
    /* Storage holds the lead screenshots attached to a quote. It is optional —
       if the SDK or the bucket is missing, reading a lead still works and only
       the "keep the screenshot" part is skipped. */
    try {
      fbStorage = firebase.storage ? firebase.storage() : null;
      /* The SDK retries a failed upload for up to ten minutes by default. With
         no bucket set up that looked like a frozen button, so give up fast. */
      // Phones on job sites often have weak signal: give uploads a full minute of retries.
      if (fbStorage && fbStorage.setMaxUploadRetryTime) fbStorage.setMaxUploadRetryTime(60000);
      if (fbStorage && fbStorage.setMaxOperationRetryTime) fbStorage.setMaxOperationRetryTime(30000);
    }
    catch (e) { console.warn("[JTProQuotes] Storage unavailable:", e && e.message); }
  } catch (e) {
    cloudInitError = e.message || String(e);
    console.error("[JTProQuotes] Firebase failed to start:", e);
  }
}

/* ---------- which company's data ----------
   JTProconstruction's records live in the top-level collections, exactly
   as before. Any other company lives under companies/{id}/..., and
   TENANT holds that id once the signed-in person's membership is read. */
let TENANT = null;
const fsBase = () => (TENANT ? db.collection("companies").doc(TENANT) : db);
const col = (name) => fsBase().collection(name);
const PRODUCT = (window.JTPQ_CONFIG && window.JTPQ_CONFIG.productName) || "S-I-Quotespro";
const IS_PLAY_APP = window.SIQ_PLAY_APP === true;
const ALLOW_COMPANY_SIGNUP = !!(window.JTPQ_CONFIG && window.JTPQ_CONFIG.allowCompanySignup);
/* Referral: links like s-i-quotespro.com/?start&ref=maria. Kept for 30 days
   on this device so it survives a reload, and saved on the company at sign-up. */
const REF_CODE = (() => {
  const clean = (v) => String(v || "").toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 30);
  try {
    const fromUrl = clean(new URLSearchParams(window.location.search).get("ref"));
    if (fromUrl) { localStorage.setItem("siq_ref", JSON.stringify({ ref: fromUrl, at: Date.now() })); return fromUrl; }
    const saved = JSON.parse(localStorage.getItem("siq_ref") || "null");
    if (saved && Date.now() - saved.at < 30 * 864e5) return clean(saved.ref);
  } catch {}
  return "";
})();
// Set while a new company account is being created, so the sign-in listener
// waits for it instead of filing the person as a JTPro associate.
let signupInFlight = null;

/* Surfaces Firestore permission problems in the console instead of
   swallowing them silently — makes rule mismatches debuggable. */
/* ================= ERROR REPORTING =================
   Crashes, failed server calls and database errors are sent to
   /api/report so they show up in Admin → System health (and as a phone
   alert to the owner) before a customer has to call about them. */
const reported = new Set();
function reportProblem(where, err) {
  try {
    if (!CLOUD || reported.size >= 15) return;
    const message = String((err && (err.message || err.reason)) || err || "").slice(0, 500);
    if (!message) return;
    const key = where + "|" + message;
    if (reported.has(key)) return;
    reported.add(key);
    const body = JSON.stringify({ where, message, stack: String((err && err.stack) || "").slice(0, 1500), cid: TENANT || "", url: location.pathname + location.search.replace(/session_id=[^&]+/, "session_id=…") });
    if (navigator.sendBeacon) navigator.sendBeacon("/api/report", new Blob([body], { type: "application/json" }));
    else fetch("/api/report", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => {});
  } catch {}
}
window.addEventListener("error", (e) => reportProblem("browser crash", e.error || e.message));
window.addEventListener("unhandledrejection", (e) => reportProblem("unhandled promise", e.reason));
/* Every call to our own /api: a 5xx, or no answer while the phone is online, is a problem worth knowing about. */
/* Phones cut off requests when the screen locks or you switch apps; those
   aren't real outages. Only count "no response" while the app is on screen,
   and only when the same call fails twice in a row within 2 minutes. */
let lastHiddenAt = 0;
document.addEventListener("visibilitychange", () => { if (document.visibilityState !== "visible") lastHiddenAt = Date.now(); else lastHiddenAt = Date.now(); });
const netFails = {};
function realOutage(key) {
  if (document.visibilityState !== "visible" || Date.now() - lastHiddenAt < 15e3 || navigator.onLine === false) return false;
  const prev = netFails[key] || 0;
  netFails[key] = Date.now();
  return prev && Date.now() - prev < 120e3;
}
(function watchApi() {
  const orig = window.fetch && window.fetch.bind(window);
  if (!orig) return;
  window.fetch = async (input, init) => {
    const url = typeof input === "string" ? input : (input && input.url) || "";
    const ours = /^\/api\/(?!report)/.test(url) || url.indexOf(location.origin + "/api/") === 0;
    try {
      const r = await orig(input, init);
      if (ours) delete netFails[url.replace(location.origin, "").split("?")[0]];
      if (ours && r.status >= 500) {
        r.clone().json().catch(() => ({})).then((j) => reportProblem("api " + url.replace(location.origin, "").split("?")[0], r.status + " " + ((j && j.error) || r.statusText || "server error")));
      }
      return r;
    } catch (e) {
      const path = url.replace(location.origin, "").split("?")[0];
      if (ours && realOutage(path)) reportProblem("api " + path, "no response twice in a row: " + ((e && e.message) || e));
      throw e;
    }
  };
})();

/* Firebase Storage needs the Blaze plan. Without a bucket every upload fails with
   storage/unknown (404) or storage/bucket-not-found; photos still work from the small copy. */
let storageMissing = false;
const isStorageMissing = (e) => {
  const code = String((e && e.code) || "");
  if (/bucket-not-found|project-not-found/.test(code)) return true;
  const body = String((e && (e.serverResponse || (e.customData && e.customData.serverResponse))) || "");
  return code === "storage/unknown" && /"code"\s*:\s*404|Not Found/i.test(body);
};

const warn = (where) => (e) => {
  console.warn("[S-I-Quotespro] " + where + ":", (e && e.message) || e);
  // Permission and server errors from the database mean something is misconfigured; offline blips don't.
  const code = String((e && e.code) || "");
  // A slow or dropped connection (storage retry limit, timeouts) isn't a fault in the app.
  // Neither is a failed full-size photo upload (storage/unknown): the small copy is kept.
  if (code && !/unavailable|cancel|aborted|deadline-exceeded|retry-limit-exceeded|storage\/unknown/.test(code)) reportProblem("database: " + where, code + " " + ((e && e.message) || ""));
};

/* A crash while drawing the screen shows a friendly message instead of a blank page, and is reported. */
class ErrorBoundary extends React.Component {
  constructor(p) { super(p); this.state = { err: null }; }
  static getDerivedStateFromError(err) { return { err }; }
  componentDidCatch(err, info) { reportProblem("screen crash", Object.assign(new Error(err && err.message || String(err)), { stack: (err && err.stack || "") + "\n" + (info && info.componentStack || "") })); }
  render() {
    if (!this.state.err) return this.props.children;
    return (
      <div className="min-h-screen flex items-center justify-center px-4" style={{ background: BRAND.navy }}>
        <div style={{ background: "#fff", borderRadius: 14, padding: 26, maxWidth: 440, textAlign: "center" }}>
          <h2 style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: 26, color: BRAND.navy, marginBottom: 8 }}>{t("SOMETHING WENT WRONG")}</h2>
          <p style={{ fontSize: 14, color: BRAND.sub, marginBottom: 16 }}>{t("Your quotes are safe. We've been notified automatically. Reload to keep working.")}</p>
          <Btn kind="gold" onClick={() => location.reload()}>{t("Reload")}</Btn>
        </div>
      </div>
    );
  }
}

const hasClaudeStore = typeof window.storage !== "undefined" && window.storage && typeof window.storage.get === "function";

async function sGet(key, fallback) {
  if (hasClaudeStore) {
    try { const r = await window.storage.get(key, true); return r ? JSON.parse(r.value) : fallback; }
    catch { return fallback; }
  }
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; }
  catch { return fallback; }
}
async function sSet(key, val) {
  if (hasClaudeStore) {
    try { await window.storage.set(key, JSON.stringify(val), true); return true; } catch { return false; }
  }
  try { localStorage.setItem(key, JSON.stringify(val)); return true; } catch { return false; }
}
async function sessionGet() {
  if (hasClaudeStore) {
    try { const r = await window.storage.get("jtpq:session", false); return r ? JSON.parse(r.value) : null; } catch { return null; }
  }
  try { const v = localStorage.getItem("jtpq:session"); return v ? JSON.parse(v) : null; } catch { return null; }
}
async function sessionSet(id) {
  if (hasClaudeStore) { try { await window.storage.set("jtpq:session", JSON.stringify(id), false); } catch {} return; }
  try { localStorage.setItem("jtpq:session", JSON.stringify(id)); } catch {}
}
async function sessionClear() {
  if (hasClaudeStore) { try { await window.storage.delete("jtpq:session", false); } catch {} return; }
  try { localStorage.removeItem("jtpq:session"); } catch {}
}
async function logActivity(by, action, quoteNo) {
  if (CLOUD) {
    try { await col("activity").add({ at: new Date().toISOString(), by: by, action: action, quoteNo: quoteNo || "" }); } catch {}
    return;
  }
  try {
    const list = await sGet("jtpq:activity", []);
    list.unshift({ at: new Date().toISOString(), by: by, action: action, quoteNo: quoteNo || "" });
    await sSet("jtpq:activity", list.slice(0, 300));
  } catch {}
}

/* Labor only (client buys the materials) or labor + materials. New quotes
   start labor-only; quotes saved before this option existed keep counting
   their materials so their totals don't change. */
const isLaborOnly = (q) => !!q && q.pricingMode === "labor";

function computeQuote(q, settings) {
  const labor = (q.crew || 0) * (q.days || 0) * (q.hoursPerDay || 0) * (q.laborRate || 0);
  const materials = isLaborOnly(q) ? 0 : (q.items || []).reduce((s, it) => s + (Number(it.qty) || 0) * (Number(it.price) || 0), 0);
  const baseCost = labor + materials;
  const overhead = baseCost * ((q.overheadPct != null ? q.overheadPct : settings.overheadPct) / 100);
  const totalCost = baseCost + overhead;
  const marginPct = q.marginPct != null ? q.marginPct : settings.targetMargin;
  const rawPrice = marginPct >= 100 ? totalCost : totalCost / (1 - marginPct / 100);
  const discount = rawPrice * ((q.discountPct || 0) / 100);
  const total = Math.max(rawPrice - discount, 0);
  const profit = total - totalCost;
  const realMargin = total > 0 ? (profit / total) * 100 : 0;
  return { labor, materials, baseCost, overhead, totalCost, rawPrice, discount, total, profit, realMargin, deposit: total * 0.5 };
}

// Device recovery is isolated by company and signed-in account. A recovered
// draft must still match its cloud revision before it may be written back.
function nativeDraftPrefix(me) { return "siq_mobile_draft:" + (TENANT || "primary") + ":" + me.id + ":"; }
function nativeDraftStore(me, quote, baseRevision) {
  try { localStorage.setItem(nativeDraftPrefix(me) + quote.id, JSON.stringify({ quote, baseRevision, at: new Date().toISOString() })); return true; }
  catch { return false; }
}
function nativeDrafts(me) {
  try { return Object.keys(localStorage).filter((key) => key.startsWith(nativeDraftPrefix(me))).map((key) => JSON.parse(localStorage.getItem(key))).filter((x) => x && x.quote).sort((a, b) => b.at.localeCompare(a.at)); }
  catch { return []; }
}
function nativeDraftRemove(me, id) { try { localStorage.removeItem(nativeDraftPrefix(me) + id); } catch {} }
function nativeDraftContent(quote) { const copy = Object.assign({}, quote); delete copy.updatedAt; delete copy.__mobileBaseRevision; return JSON.stringify(copy); }
function nativeRevision(quote) { return quote ? (quote.updatedAt || quote.createdAt || null) : null; }
function nativeQuoteErrors(q, settings, submit) {
  const errors = [];
  if (!String(q.clientName || "").trim()) errors.push("Enter the client's name.");
  for (const [key, label, min, max] of [["crew", "Crew size", 1, 1000], ["days", "Days on site", 0, 10000], ["hoursPerDay", "Hours per day", 0, 24], ["laborRate", "Hourly labor rate", 0, 100000], ["overheadPct", "Overhead", 0, 1000], ["marginPct", "Margin", 0, 99.99], ["discountPct", "Discount", 0, 100]]) {
    const value = Number(q[key] == null ? (key === "overheadPct" ? settings.overheadPct : key === "marginPct" ? settings.targetMargin : 0) : q[key]);
    if (!Number.isFinite(value) || value < min || value > max || (key === "crew" && !Number.isInteger(value))) errors.push(label + " must be " + (key === "crew" ? "a whole number " : "") + "between " + min + " and " + max + ".");
  }
  if (!isLaborOnly(q) && (q.items || []).some((x) => !Number.isFinite(Number(x.qty)) || !Number.isFinite(Number(x.price)) || Number(x.qty) < 0 || Number(x.price) < 0)) errors.push("Material quantities and prices must be zero or greater.");
  const total = computeQuote(q, settings).total;
  if (!Number.isFinite(total) || (submit && total <= 0)) errors.push("Add labor or materials so the quote total is greater than $0.");
  return errors;
}

function marginHealth(m) {
  if (m < 10) return { color: BRAND.red, label: t("Too thin — you're barely covering costs") };
  if (m < 20) return { color: BRAND.amber, label: t("Thin margin — fine for repeat clients") };
  if (m <= 38) return { color: BRAND.green, label: t("Healthy — profitable and competitive") };
  return { color: BRAND.amber, label: t("High margin — double-check competitiveness") };
}

/* ---------- shared UI ---------- */
const Field = ({ label, children, hint }) => (
  <label className="block mb-4">
    <span className="block text-xs mb-1" style={{ color: BRAND.sub, fontFamily: "'Barlow Condensed', sans-serif", letterSpacing: "0.08em", fontWeight: 600, textTransform: "uppercase" }}>{label}</span>
    {children}
    {hint && <span className="block text-xs mt-1" style={{ color: BRAND.sub }}>{hint}</span>}
  </label>
);

const inputStyle = {
  width: "100%", padding: "10px 12px", borderRadius: 8, border: `1.5px solid ${BRAND.line}`,
  background: "#fff", color: BRAND.ink, fontSize: 15, fontFamily: "'Barlow', sans-serif", outline: "none",
};

const Btn = ({ children, onClick, kind = "primary", disabled, small }) => {
  const styles = {
    primary: { background: BRAND.navy, color: "#fff", border: `1.5px solid ${BRAND.navy}` },
    gold: { background: BRAND.gold, color: BRAND.navy, border: `1.5px solid ${BRAND.gold}`, fontWeight: 700 },
    ghost: { background: "transparent", color: BRAND.navy, border: `1.5px solid ${BRAND.line}` },
    danger: { background: "transparent", color: BRAND.red, border: `1.5px solid ${BRAND.red}` },
  };
  return (
    <button type="button" onClick={onClick} disabled={disabled}
      style={Object.assign({}, styles[kind], { padding: small ? "6px 14px" : "11px 20px", borderRadius: 8, fontSize: small ? 13 : 15, fontWeight: 600, cursor: disabled ? "not-allowed" : "pointer", opacity: disabled ? 0.5 : 1 })}>
      {children}
    </button>
  );
};

const Badge = ({ status }) => {
  const s = STATUS[status] || STATUS.pending;
  return <span style={{ background: s.bg, color: s.color, padding: "3px 10px", borderRadius: 99, fontSize: 12, fontWeight: 700, whiteSpace: "nowrap" }}>{s.label}</span>;
};

const Card = ({ children, style }) => (
  <div style={Object.assign({ background: "#fff", border: `1px solid ${BRAND.line}`, borderRadius: 12, padding: 20 }, style)}>{children}</div>
);

/* ================= PHONE ALERTS =================
   Real notifications — sound, vibration, lock screen, a badge on the app
   icon — through standard Web Push. The private key lives in Vercel; this
   public half is safe to ship.

   iPhone: Apple only allows this for web apps added to the Home Screen
   (Share → Add to Home Screen), opened from that icon. Android and desktop
   Chrome/Edge work straight from the browser. */
const VAPID_PUBLIC = (window.JTPQ_CONFIG && window.JTPQ_CONFIG.vapidPublicKey)
  || "BHJZrgFysdU8GUtlP0FM04D_brRVTjfNOdYX-VBnEBzWewiM0g7tpksbZkKF0snEyVBHPxPcxAK31Frtap6bMSY";

const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isStandalone = () => (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || window.navigator.standalone === true;
const nativePush = () => { if (window.SIQ_PLAY_APP && !window.SIQ_NATIVE_PUSH_ENABLED) return null; try { return window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform() ? window.Capacitor.Plugins.PushNotifications : null; } catch { return null; } };
const pushSupported = () => !(IS_PLAY_APP && !window.SIQ_NATIVE_PUSH_ENABLED) && (!!nativePush() || "serviceWorker" in navigator && "PushManager" in window && "Notification" in window);

let swReg = null;
async function getSW() {
  if (swReg) return swReg;
  if (!("serviceWorker" in navigator)) return null;
  try { swReg = await navigator.serviceWorker.register("/sw.js", { scope: "/" }); await navigator.serviceWorker.ready; }
  catch (e) { warn("service worker")(e); swReg = null; }
  return swReg;
}

const b64uToBytes = (s) => {
  const pad = "=".repeat((4 - (s.length % 4)) % 4);
  const raw = atob((s + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};
const deviceKey = (endpoint) => { let h = 5381; for (let i = 0; i < endpoint.length; i++) h = ((h << 5) + h + endpoint.charCodeAt(i)) >>> 0; return "d" + h.toString(36); };

/* Subscribes this device and files it under your name. `ask` = allowed to
   show the permission prompt (must come from a tap). */
async function enablePush(me, ask) {
  if (!CLOUD || !pushSupported()) return "unsupported";
  const NP = nativePush();
  if (NP) {
    let st = (await NP.checkPermissions()).receive;
    if (st === "prompt" && ask) st = (await NP.requestPermissions()).receive;
    if (st !== "granted") return st === "denied" ? "denied" : "default";
    const tok = await new Promise((res, rej) => {
      NP.addListener("registration", (t) => res(t.value));
      NP.addListener("registrationError", (e) => rej(new Error(e.error || "registration failed")));
      NP.register();
    });
    await col("pushSubs").doc(me.id).set({
      uid: me.id, name: me.name || "", updatedAt: new Date().toISOString(),
      subs: { ["n" + deviceKey(tok)]: { native: true, fcmToken: tok, ua: (window.Capacitor.getPlatform && window.Capacitor.getPlatform()) || "native", at: new Date().toISOString() } },
    }, { merge: true });
    return "on";
  }
  if (isIOS() && !isStandalone()) return "needs-install";
  let perm = Notification.permission;
  if (perm === "default" && ask) perm = await Notification.requestPermission();
  if (perm !== "granted") return perm === "denied" ? "denied" : "default";
  const reg = await getSW();
  if (!reg) return "unsupported";
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uToBytes(VAPID_PUBLIC) });
  const j = sub.toJSON();
  await col("pushSubs").doc(me.id).set({
    uid: me.id, name: me.name || "", updatedAt: new Date().toISOString(),
    subs: { [deviceKey(j.endpoint)]: { endpoint: j.endpoint, keys: j.keys, ua: navigator.userAgent.slice(0, 160), at: new Date().toISOString() } },
  }, { merge: true });
  return "on";
}

async function tellServer(payload) {
  if (!CLOUD || !fbAuth || !fbAuth.currentUser) return null;
  try {
    const idToken = await fbAuth.currentUser.getIdToken();
    const r = await fetch("/api/notify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(Object.assign({ idToken }, payload)) });
    return { ok: r.ok, data: await r.json().catch(() => ({})) };
  } catch (e) { warn("notify")(e); return null; }
}

/* A short two-tone chime + vibration for alerts that arrive while the app is
   open (the phone's own notification covers it when the app is closed). */
function chime() {
  try { if (navigator.vibrate) navigator.vibrate([180, 90, 180]); } catch {}
  try {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const ac = new AC(); const t = ac.currentTime;
    [[880, 0], [1320, 0.16]].forEach(([f, d]) => {
      const o = ac.createOscillator(), g = ac.createGain();
      o.frequency.value = f; o.type = "sine";
      g.gain.setValueAtTime(0.0001, t + d); g.gain.exponentialRampToValueAtTime(0.25, t + d + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.28);
      o.connect(g); g.connect(ac.destination); o.start(t + d); o.stop(t + d + 0.3);
    });
    setTimeout(() => ac.close && ac.close(), 800);
  } catch {}
}

function AlertsBell({ me }) {
  const [state, setState] = useState("checking");
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      if (!CLOUD || !pushSupported()) { if (alive) setState(isIOS() && !isStandalone() ? "needs-install" : "unsupported"); return; }
      if (isIOS() && !isStandalone()) { if (alive) setState("needs-install"); return; }
      if (Notification.permission === "granted") {
        // Quietly refresh this device's registration on every visit.
        try { const s = await enablePush(me, false); if (alive) setState(s); } catch (e) { warn("push refresh")(e); if (alive) setState("default"); }
      } else if (alive) setState(Notification.permission === "denied" ? "denied" : "default");
    })();
    return () => { alive = false; };
  }, [me && me.id]);

  const turnOn = async () => {
    setBusy(true); setMsg("");
    try {
      const s = await enablePush(me, true);
      setState(s);
      if (s === "on") {
        const r = await tellServer({ test: true });
        setMsg(r && r.ok ? t("Alerts are on — a test alert is on its way.") : t("Alerts are on for this device. ") + ((r && r.data && r.data.error) || ""));
        logActivity(me.name, "Turned on phone alerts");
      }
    } catch (e) { setMsg(e.message || t("Couldn't turn alerts on.")); }
    setBusy(false);
  };
  const test = async () => {
    setBusy(true); setMsg("");
    const r = await tellServer({ test: true });
    setMsg(r && r.ok ? t("Test sent — it should arrive in a few seconds.") : ((r && r.data && r.data.error) || t("Couldn't send the test.")));
    setBusy(false);
  };

  if (!CLOUD) return null;
  const on = state === "on";
  const p = { fontSize: 13, color: BRAND.ink, lineHeight: 1.5, marginBottom: 8 };
  return (
    <div style={{ position: "relative" }}>
      <button onClick={() => setOpen(!open)} title={on ? "Phone alerts are on" : "Turn on phone alerts"}
        style={{ background: on ? "transparent" : BRAND.gold, color: on ? BRAND.goldBright : BRAND.navy, border: on ? "1px solid rgba(227,185,60,0.5)" : "none", padding: "6px 11px", borderRadius: 7, fontWeight: 700, fontSize: 13, cursor: "pointer" }}>
        {on ? t("🔔 Alerts on") : t("🔔 Turn on alerts")}
      </button>
      {open && (
        <div style={{ position: "fixed", left: "50%", transform: "translateX(-50%)", top: 72, width: 320, maxWidth: "calc(100vw - 32px)", background: "#fff", borderRadius: 12, boxShadow: "0 10px 30px rgba(0,0,0,0.25)", padding: 16, zIndex: 40 }}>
          <div style={{ fontWeight: 700, color: BRAND.navy, marginBottom: 8 }}>{t("Phone alerts")}</div>
          {state === "on" && <div style={p}>{t("This device will ring and vibrate for")} {canManage(me) ? t("quotes waiting for your approval and new Thumbtack leads") : t("quotes that are approved or sent back to you")} {t("— even with the app closed.")}</div>}
          {state === "default" && <div style={p}>{t("Get a sound, vibration and a badge on your phone for")} {canManage(me) ? t("quotes waiting for approval and new leads") : t("approved and sent-back quotes")}{t(". Tap below, then choose")} <strong>{t("Allow")}</strong>.</div>}
          {state === "needs-install" && (
            <div style={p}>{t("On iPhone, alerts only work from the Home Screen app:")}<ol style={{ paddingLeft: 18, margin: "6px 0" }}>
                <li style={{ listStyle: "decimal" }}>{t("Tap the")} <strong>{t("Share")}</strong> {t("button (square with an arrow) in Safari")}</li>
                <li style={{ listStyle: "decimal" }}>{t("Choose")} <strong>{t("Add to Home Screen")}</strong> {t("→ Add")}</li>
                <li style={{ listStyle: "decimal" }}>{t("Open")} <strong>{PRODUCT}</strong> {t("from the new icon, sign in, and tap")} <strong>{t("Turn on alerts")}</strong></li>
              </ol>
            </div>
          )}
          {state === "denied" && <div style={p}>{t("Notifications are blocked for this site. Allow them in your phone's settings (Chrome: ⋮ → Settings → Site settings → Notifications; iPhone: Settings → Notifications →")} {PRODUCT}{t("), then reload.")}</div>}
          {state === "unsupported" && <div style={p}>{t("This browser can't receive alerts. Use Chrome on Android, Safari from the Home Screen on iPhone, or Chrome/Edge on a computer.")}</div>}
          {state === "checking" && <div style={p}>{t("Checking…")}</div>}
          {msg && <div style={{ fontSize: 12.5, fontWeight: 600, color: msg.indexOf("on") >= 0 || msg.indexOf("sent") >= 0 ? BRAND.green : BRAND.red, marginBottom: 8 }}>{msg}</div>}
          <div className="flex gap-2 flex-wrap">
            {state === "default" && <Btn small kind="gold" onClick={turnOn} disabled={busy}>{busy ? t("Turning on…") : t("Turn on alerts")}</Btn>}
            {state === "on" && <Btn small kind="ghost" onClick={test} disabled={busy}>{busy ? t("Sending…") : t("Send test alert")}</Btn>}
            <Btn small kind="ghost" onClick={() => setOpen(false)}>{t("Close")}</Btn>
          </div>
        </div>
      )}
    </div>
  );
}

/* ================= ROOT ================= */
function App() {
  const [users, setUsers] = useState(null);
  const [quotes, setQuotes] = useState(null);
  const [settings, setSettings] = useState(null);
  const [me, setMe] = useState(null);
  const [view, setView] = useState("dashboard");
  const [activeQuote, setActiveQuote] = useState(null);
  const [previewQuote, setPreviewQuote] = useState(null);
  const [toast, setToast] = useState(null);
  const [joinGate, setJoinGate] = useState(null);
  const [pending, setPending] = useState(null);
  const [leadLater, setLeadLater] = useState(false);
  const [billing, setBilling] = useState(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [receiptId, setReceiptId] = useState("");
  const [adminOpen, setAdminOpen] = useState("");

  useEffect(() => {
    if (!IS_PLAY_APP) return;
    const back = (event) => {
      if (previewQuote) { event.preventDefault(); setPreviewQuote(null); }
      else if (receiptId) { event.preventDefault(); setReceiptId(""); }
      else if (helpOpen) { event.preventDefault(); setHelpOpen(false); }
      else if (view !== "dashboard") { event.preventDefault(); setView("dashboard"); setActiveQuote(null); }
    };
    window.addEventListener("siq-native-back", back);
    return () => window.removeEventListener("siq-native-back", back);
  }, [view, previewQuote, receiptId, helpOpen]);

  const DEFAULT_SETTINGS ={ laborRate: 35, overheadPct: 10, targetMargin: 25, requireTeamCode: false, teamCode: "JTPRO-" + Math.random().toString(36).slice(2, 6).toUpperCase() };

  useEffect(() => {
    if (CLOUD) {
      let unsubQ = null, unsubU = null, unsubS = null;

      /* The sign-up screen needs the team code before anyone is signed in,
         so it lives in its own publicly-readable document. Pricing settings
         stay private. */
      db.collection("settings").doc("joincode").onSnapshot((d) => {
        setJoinGate(d.exists ? d.data() : { requireTeamCode: false, teamCode: "" });
      }, (e) => { warn("join code")(e); setJoinGate({ requireTeamCode: false, teamCode: "" }); });

      fbAuth.onAuthStateChanged(async (fu) => {
        if (unsubQ) { unsubQ(); unsubQ = null; }
        if (unsubU) { unsubU(); unsubU = null; }
        if (unsubS) { unsubS(); unsubS = null; }
        if (!fu) { setMe(null); setPending(null); setUsers({}); setQuotes({}); setSettings(DEFAULT_SETTINGS); return; }

        let profile;
        // A company being created right now: let it finish first.
        if (signupInFlight) { try { await signupInFlight; } catch {} }
        TENANT = null;
        try {
          const m = await db.collection("memberships").doc(fu.uid).get();
          if (m.exists && m.data().companyId) TENANT = m.data().companyId;
        } catch (e) { /* no membership — a JTPro account */ }
        applyBrand(null, !TENANT);
        const ref = col("users").doc(fu.uid);
        try {
          let snap = await ref.get();
          if (!snap.exists && TENANT) throw new Error("Your company profile is missing. Ask your company's owner to check your account.");
          if (!snap.exists) {
            const isTheOwner = fu.email.toLowerCase() === OWNER_EMAIL.toLowerCase();
            await ref.set({ id: fu.uid, name: fu.displayName || fu.email, username: fu.email, email: fu.email,
              role: isTheOwner ? "owner" : "associate",
              // New associates wait for the owner to approve them.
              active: isTheOwner, createdAt: new Date().toISOString() });
            snap = await ref.get();
          }
          profile = snap.data();
        } catch (e) {
          warn("could not load your profile")(e);
          alert(t("Could not reach the database. Check your connection and try again."));
          fbAuth.signOut(); return;
        }
        // Not approved yet (or switched off again) — park them on a waiting
        // screen and subscribe to their own profile so approval lands live.
        if (profile.active !== true) {
          setPending(profile);
          setUsers({}); setQuotes({}); setSettings(DEFAULT_SETTINGS);
          unsubU = ref.onSnapshot((d) => {
            const p = d.data();
            if (p && p.active === true) window.location.reload();
            else setPending(p || profile);
          }, warn("pending profile"));
          return;
        }
        setPending(null);
        const owner = isOwnerRole(profile);
        const manager = canManage(profile);

        // Settings are readable only once signed in, so subscribe here.
        unsubS = col("settings").doc("company").onSnapshot((d) => {
          if (d.exists) { applyBrand(d.data(), !TENANT); setSettings(d.data()); }
          else {
            // Only the owner is allowed to seed the settings document.
            if (owner) col("settings").doc("company").set(DEFAULT_SETTINGS).catch(warn("seed settings"));
            applyBrand(null, !TENANT);
            setSettings(DEFAULT_SETTINGS);
          }
        }, (e) => { warn("settings")(e); setSettings(DEFAULT_SETTINGS); });

        unsubU = col("users").onSnapshot((s) => {
          const o = {}; s.forEach((d) => (o[d.id] = d.data())); setUsers(o);
        }, (e) => { warn("team list")(e); setUsers({ [profile.id]: profile }); });

        const qref = manager ? col("quotes") : col("quotes").where("createdBy", "==", fu.uid);
        unsubQ = qref.onSnapshot((s) => {
          const o = {}; s.forEach((d) => (o[d.id] = d.data())); setQuotes(o);
        }, (e) => { warn("quotes")(e); setQuotes({}); });

        setMe(profile);
      });
      return;
    }
    (async () => {
      const u = await sGet("jtpq:users", {});
      const q = await sGet("jtpq:quotes", {});
      const s = await sGet("jtpq:settings", DEFAULT_SETTINGS);
      setUsers(u); setQuotes(q); setSettings(s);
      if (Object.keys(u).length === 0) await sSet("jtpq:settings", s);
      const sessId = await sessionGet();
      if (sessId && u[sessId] && u[sessId].active !== false) setMe(u[sessId]);
    })();
  }, []);

  const notify = (msg) => { setToast(msg); setTimeout(() => setToast(null), 3000); };
  const saveUsers = async (u) => {
    if (CLOUD) { const cur = users || {}; for (const id in u) { if (JSON.stringify(u[id]) !== JSON.stringify(cur[id])) await col("users").doc(id).set(u[id]); } return; }
    setUsers(u); await sSet("jtpq:users", u);
  };
  const saveQuotes = async (q) => { setQuotes(q); await sSet("jtpq:quotes", q); };
  /* Removes a person's profile. Their quotes are untouched — those are
     permanent by design and stay attributed to their name. */
  const deleteUser = async (id) => {
    if (CLOUD) { await col("users").doc(id).delete(); return; }
    const next = Object.assign({}, users); delete next[id];
    setUsers(next); await sSet("jtpq:users", next);
  };
  const saveSettings = async (s) => {
    if (CLOUD) {
      const before = settings || {};
      const oldCode = String(before.teamCode || "").toUpperCase(), newCode = String(s.teamCode || "").toUpperCase();
      /* Another company: its team code is a public lookup key that points new
         associates at this company. Claim the new code first, so a code that
         already belongs to someone else is refused before anything changes. */
      if (TENANT && newCode && newCode !== oldCode) {
        try { await db.collection("joincodes").doc(newCode).set({ companyId: TENANT, companyName: (s.profile && s.profile.name) || COMPANY.name }); }
        catch (e) { warn("save join code")(e); throw new Error("That team code is already taken. Pick a different one."); }
      }
      await col("settings").doc("company").set(s);
      if (TENANT) {
        if (newCode && newCode !== oldCode && oldCode) await db.collection("joincodes").doc(oldCode).delete().catch(warn("retire join code"));
        if (s.profile && s.profile.name && s.profile.name !== ((before.profile && before.profile.name) || "")) {
          db.collection("companies").doc(TENANT).update({ name: s.profile.name, updatedAt: new Date().toISOString() }).catch(warn("rename company"));
        }
        applyBrand(s, false);
        return;
      }
      // Mirror the join gate to the public doc the sign-up screen reads.
      await db.collection("settings").doc("joincode")
        .set({ requireTeamCode: !!s.requireTeamCode, teamCode: s.teamCode || "" })
        .catch(warn("save join code"));
      applyBrand(s, true);
      return;
    }
    setSettings(s); await sSet("jtpq:settings", s);
  };

  /* ---- WAITING-FOR-REVIEW ALERT ----
     The quote list is a live Firestore listener, so a submission from an
     associate arrives here the moment they send it. The count goes in the
     browser tab title, which is what you notice when the app is open in
     another tab, and a new arrival raises a toast. The email from
     /api/notify is what reaches you when the app is closed.

     These hooks must sit ABOVE the early returns below: React needs the
     same hooks called on every render, and the loading / sign-in screens
     return early. Declared after them, the app crashed the moment the
     data finished loading. */
  const managerNow = !!me && canManage(me);
  const pendingCount = managerNow && quotes ? Object.values(quotes).filter((q) => q.status === "pending").length : 0;
  const seenPending = useRef(null);
  useEffect(() => {
    if (!me) { document.title = PRODUCT; seenPending.current = null; return; }
    document.title = (pendingCount > 0 && managerNow ? "(" + pendingCount + ") " : "") + (TENANT ? COMPANY.name : PRODUCT);
    if (!managerNow) return;
    // The first pass after signing in only records where things stand — it
    // must not announce quotes that were already waiting.
    if (seenPending.current === null) { seenPending.current = pendingCount; return; }
    if (pendingCount > seenPending.current) {
      const n = pendingCount - seenPending.current;
      chime();
      notify(n === 1 ? t("A quote was just submitted for your approval.") : n + t(" quotes were just submitted for your approval."));
    }
    seenPending.current = pendingCount;
  }, [pendingCount, managerNow, me]);

  /* Plan & billing for companies other than JTProconstruction. Coming back
     from Stripe Checkout (?billing=done) saves the new plan straight away. */
  useEffect(() => {
    if (!CLOUD || !me || !TENANT) { setBilling(null); return; }
    let live = true;
    const qs = new URLSearchParams(window.location.search);
    const flag = qs.get("billing"), sessionId = qs.get("session_id") || "";
    if (flag) { try { window.history.replaceState(null, "", window.location.pathname === "/" ? "/app" : window.location.pathname); } catch {} }
    const load = async () => {
      try {
        let b;
        if (flag === "done" && sessionId) {
          b = await billingCall("sync", { sessionId });
          if (live) notify(b.billingStatus === "trialing" ? t("You're all set — free trial running. The $1 hold was released.") : t("Your plan is active. Thank you!"));
        } else b = await billingCall("status");
        if (flag === "cancel" && live) notify(t("Checkout canceled — nothing was charged."));
        if (live) setBilling(b);
      } catch (e) { warn("billing")(e); if (live) setBilling({ access: "ok", error: e.message }); }
    };
    load();
    const t = setInterval(load, 30 * 60 * 1000);
    return () => { live = false; clearInterval(t); };
  }, [me && me.id]);

  /* Free trial = 14 days or 7 quotes. Re-check the count whenever a quote is
     added, so the 6th-quote heads-up and the 7th-quote gate appear right away. */
  const quoteCount = quotes ? Object.keys(quotes).length : 0;
  useEffect(() => {
    if (!CLOUD || !me || !TENANT || !billing || !billing.enabled || billing.access === "ok" && billing.billingStatus === "active") return;
    const t = setTimeout(() => { billingCall("status").then(setBilling).catch(warn("billing refresh")); }, 2500);
    return () => clearTimeout(t);
  }, [quoteCount]);
  const [planOpen, setPlanOpen] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [askedReview, setAskedReview] = useState(false);
  const reviewSeen = () => { try { return !!(localStorage.getItem("siq_asked_review_" + (TENANT || "")) || localStorage.getItem("siq_reviewed_" + (TENANT || ""))); } catch { return true; } };
  // Ask an owner once, after they've made 5 quotes (never on top of the free-quote heads-up).
  const inTrial = !IS_PLAY_APP && !!(TENANT && billing && billing.enabled && billing.quoteLimit && billing.billingStatus !== "active" && ["trial", "ok"].includes(billing.access));
  const warnKey = "siq_warn_lastquote_" + (TENANT || "");
  const [warned, setWarned] = useState(() => { try { return !!localStorage.getItem(warnKey); } catch { return false; } });
  const showLastQuoteAlert = inTrial && !warned && billing.quotesUsed === billing.quoteLimit - 1;
  const dismissLastQuote = () => { try { localStorage.setItem(warnKey, "1"); } catch {} setWarned(true); };
  const askReview = !!(TENANT && me && isOwnerRole(me) && !askedReview && !reviewSeen() && !showLastQuoteAlert && !planOpen && quoteCount >= 5 && !(billing && ["locked", "limit", "suspended"].includes(billing.access)));

  /* A help-request alert opens that company in the admin portal (?admin=<cid>). */
  useEffect(() => {
    if (!me || TENANT) return;
    const a = new URLSearchParams(window.location.search).get("admin");
    if (a === null) return; // ?admin opens the Admin tab; ?admin=<company id> opens that company
    setAdminOpen(a || ""); setView("admin");
    try { window.history.replaceState(null, "", window.location.pathname === "/" ? "/app" : window.location.pathname); } catch {}
  }, [me && me.id]);

  /* Tapping a notification opens the quote it was about (?quote=<id>). */
  useEffect(() => {
    if (!me || !quotes) return;
    const id = new URLSearchParams(window.location.search).get("quote");
    if (!id) return;
    const target = quotes[id];
    if (target) { setActiveQuote(target); setView("edit"); }
    try { window.history.replaceState(null, "", window.location.pathname === "/" ? "/app" : window.location.pathname); } catch {}
  }, [me && me.id, !!quotes]);
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const onMsg = (e) => { if (e.data && e.data.type === "open-url" && e.data.url) window.location.href = e.data.url; };
    navigator.serviceWorker.addEventListener("message", onMsg);
    return () => navigator.serviceWorker.removeEventListener("message", onMsg);
  }, []);

  // The number on the app icon: quotes waiting for you.
  useEffect(() => {
    try {
      if (!navigator.setAppBadge) return;
      if (me && managerNow && pendingCount > 0) navigator.setAppBadge(pendingCount);
      else navigator.clearAppBadge && navigator.clearAppBadge();
    } catch {}
  }, [pendingCount, managerNow, me]);

  if (cloudInitError) return (
    <div className="min-h-screen flex items-center justify-center px-4" style={{ background: BRAND.navy }}>
      <div style={{ background: "#fff", borderRadius: 14, padding: 26, maxWidth: 460 }}>
        <h2 style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: 24, color: BRAND.navy, marginBottom: 8 }}>{t("CONFIGURATION PROBLEM")}</h2>
        <p style={{ fontSize: 14, color: BRAND.sub }}>{t("The database settings in")} <code>config.js</code> {t("are not valid, so the app cannot start.")}</p>
        <p style={{ fontSize: 13, color: BRAND.red, marginTop: 10 }}>{cloudInitError}</p>
      </div>
    </div>
  );

  // quotes must be loaded too — rendering before it arrives crashes the dashboard.
  if (!users || !settings || (me && !quotes)) return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: BRAND.navy }}>
      <div style={{ color: BRAND.gold, fontFamily: "'Barlow Condensed', sans-serif", fontSize: 24, letterSpacing: "0.15em" }}>{t("LOADING")} {PRODUCT.toUpperCase()}…</div>
    </div>
  );

  if (pending) return <PendingApproval profile={pending} onSignOut={() => fbAuth.signOut()} />;

  if (!me) return CLOUD
    ? <CloudAuth gate={joinGate} />
    : <Auth users={users} settings={settings} onSaveUsers={saveUsers} onLogin={async (u) => { setMe(u); await sessionSet(u.id); logActivity(u.name, "Signed in"); }} />;

  const isOwner = isOwnerRole(me);
  const isManager = canManage(me);
  const myQuotes = Object.values(quotes).filter((q) => q.createdBy === me.id);
  const visibleQuotes = isManager ? Object.values(quotes) : myQuotes;

  const upsertQuote = async (q, options) => {
    q = await fitQuoteForSave(q);
    if (CLOUD) {
      const before = quotes && quotes[q.id];
      /* Once a photo's full-size copy is in Storage, the saved quote no longer
         carries its small copy too — dropping the thumb from attachments that
         have a url keeps photo-heavy quotes under Firestore's 1 MB limit.
         Rendering already prefers the url (attSrc, the PDF), so nothing changes
         on screen; the copy in memory keeps its thumb.
         An attachment with no Storage copy can still carry an oversized thumb
         saved before the 320px standard; re-encoding those on the way out
         heals older quotes back under the limit. A failed re-encode keeps
         the original thumb — a save must never drop a photo. */
      const atts = q.attachments || [];
      const prepared = await Promise.all(atts.map(async (a) => {
        if (!a || !a.thumb) return a;
        if (a.url) { const copy = Object.assign({}, a); delete copy.thumb; return copy; }
        if (typeof a.thumb === "string" && a.thumb.indexOf("data:image") === 0 && a.thumb.length > 40000) {
          try {
            const smaller = await reshrinkThumb(a.thumb);
            if (smaller && smaller.length < a.thumb.length) return Object.assign({}, a, { thumb: smaller });
          } catch (e) { /* keep the original thumb */ }
        }
        return a;
      }));
      const toSave = prepared.some((a, i) => a !== atts[i]) ? Object.assign({}, q, { attachments: prepared }) : q;
      if (IS_PLAY_APP) {
        const reference = col("quotes").doc(q.id);
        await db.runTransaction(async (transaction) => {
          const current = await transaction.get(reference);
          const currentQuote = current.exists ? current.data() : null;
          if (options && Object.prototype.hasOwnProperty.call(options, "expectedRevision") && nativeRevision(currentQuote) !== options.expectedRevision) throw new Error("This quote changed on another device. Your edits are kept on this phone. Reopen the current quote before applying changes.");
          const signatures = currentQuote ? currentQuote.signatures : null;
          transaction.set(reference, Object.assign({}, toSave, signatures ? { signatures } : {}));
        });
      } else await col("quotes").doc(q.id).set(toSave);
      /* A quote changing hands tells the right people — submitted → the
         approvers, approved or sent back → the associate. Fired after the
         save so the server reads the real stored quote, never trusting what
         the browser says. Autosaves don't change status, so they never ping. */
      if ((!before || before.status !== q.status) && ["pending", "approved", "changes"].includes(q.status)) {
        tellServer({ quoteId: q.id });
      }
      return;
    }
    const next = Object.assign({}, quotes); next[q.id] = q; await saveQuotes(next);
  };
  /* Permanent erase. Owner only, and deliberately separate from voiding. */
  const deleteQuote = async (id) => {
    if (CLOUD) { await col("quotes").doc(id).delete(); return; }
    const next = Object.assign({}, quotes); delete next[id]; await saveQuotes(next);
  };
  const saveSignature = async (quote, role, signature) => {
    const matches = (current) => current && ["approved", "sent", "negotiating", "won"].includes(current.status)
      && signatureFingerprint(current, settings) === signature.fingerprint;
    const amend = (current) => {
      if (!matches(current)) throw new Error("This quote changed. Reopen it and review the current version before signing.");
      if (current.signatures && current.signatures[role] && current.signatures[role].fingerprint === signature.fingerprint) {
        throw new Error("This signature is already recorded.");
      }
      return Object.assign({}, current, {
        signatures: Object.assign({}, current.signatures || {}, { [role]: signature }),
        history: (current.history || []).concat([{ at: signature.at, by: me.name, action: "Recorded " + role + " signature" }]),
      });
    };
    let updated;
    if (CLOUD) {
      const reference = col("quotes").doc(quote.id);
      await db.runTransaction(async (transaction) => {
        const snapshot = await transaction.get(reference);
        updated = amend(snapshot.exists ? snapshot.data() : null);
        transaction.set(reference, updated);
      });
    } else {
      updated = amend(quotes[quote.id]);
      await upsertQuote(updated);
    }
    setPreviewQuote(updated);
    notify(t("Signature recorded."));
  };
  const logout = async () => {
    if (IS_PLAY_APP && nativeDrafts(me).length && !window.confirm("There are unsynced quote edits on this phone. Signing out will erase those device copies. Stay signed in to recover and save them. Sign out and erase device copies?")) return;
    if (IS_PLAY_APP) nativeDrafts(me).forEach((x) => nativeDraftRemove(me, x.quote.id));
    if (CLOUD) { await fbAuth.signOut(); TENANT = null; applyBrand(null, true); setMe(null); setView("dashboard"); return; }
    setMe(null); setView("dashboard"); await sessionClear();
  };

  // A plan is needed: owners pick one (card + $1 hold), others wait for the owner.
  if (TENANT && billing && ["locked", "limit", "suspended"].includes(billing.access)) {
    return <><BillingGate billing={billing} isOwner={isOwner} onSignOut={logout} notify={notify} onBilling={setBilling} />{toast && <div style={{ position: "fixed", bottom: 20, left: "50%", transform: "translateX(-50%)", background: BRAND.navy, color: "#fff", padding: "10px 18px", borderRadius: 8, fontSize: 14, zIndex: 50 }}>{toast}</div>}</>;
  }

  const navItems = [["dashboard", "Dashboard"], ["new", "New quote"]];
  if (isManager) navItems.push(["team", "Team & review"]);
  if (isManager) navItems.push(["receipts", "Receipts"]);
  if (isOwner) navItems.push(["settings", "Settings"]);
  if (!IS_PLAY_APP && !TENANT && isOwner && CLOUD) navItems.push(["admin", "Admin"]);

  return (
    <div className="min-h-screen" style={{ background: BRAND.paper, color: BRAND.ink }}>
      <header style={{ background: BRAND.navy, borderBottom: `3px solid ${BRAND.gold}` }}>
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-3">
            {COMPANY.logo
              ? <img src={COMPANY.logo} alt="" style={{ width: 38, height: 38, objectFit: "contain", background: "#fff", borderRadius: 8 }} />
              : <div style={{ width: 38, height: 38, background: BRAND.gold, borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 700, fontSize: 19, color: BRAND.navy }}>{COMPANY.initials}</div>}
            <div>
              <div style={{ color: "#fff", fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 700, fontSize: 21, letterSpacing: "0.05em", lineHeight: 1 }}>{COMPANY.name.toUpperCase()}</div>
              <div style={{ color: BRAND.goldBright, fontSize: 11, letterSpacing: "0.1em" }}>{PRODUCT.toUpperCase()}</div>
            </div>
          </div>
          <nav aria-label={t("Account")} className="flex items-center gap-1 flex-wrap">
            {!IS_PLAY_APP && navItems.map(([k, l]) => (
              <button key={k} onClick={() => { setView(k); setActiveQuote(null); }}
                style={{ background: view === k ? BRAND.gold : "transparent", color: view === k ? BRAND.navy : "#D8DEE9", border: "none", padding: "7px 14px", borderRadius: 7, fontWeight: 600, fontSize: 14, cursor: "pointer" }}>{t(l)}</button>
            ))}
            {TENANT && <button onClick={() => setHelpOpen(true)} style={{ background: "transparent", color: BRAND.goldBright, border: `1px solid ${BRAND.gold}`, padding: "6px 12px", borderRadius: 7, fontWeight: 700, fontSize: 13, cursor: "pointer" }}>{t("Help")}</button>}
            <AlertsBell me={me} />
            <LangSwitch dark /><button onClick={logout} style={{ background: "transparent", color: "#8FA0B8", border: "none", padding: "7px 10px", fontSize: 13, cursor: "pointer" }}>{t("Sign out")}</button>
          </nav>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-6">
        <div className="mb-4 text-sm" style={{ color: BRAND.sub }}>{t("Signed in as")} <strong style={{ color: BRAND.ink }}>{me.name}</strong> · {ROLE_LABEL[roleOf(me)]}
        </div>

        {view === "dashboard" && inTrial && <TrialBanner billing={billing} isOwner={isOwner} onChoose={() => setPlanOpen(true)} />}
        {view === "dashboard" && TENANT && isOwner && !(settings.leadSetup && settings.leadSetup.done) && !leadLater && (
          <ThumbtackSetup settings={settings} quotes={quotes} compact onPatch={mergeSettings} onDismiss={(done) => { setLeadLater(true); if (done) notify(t("Lead inbox connected — new leads will show up here.")); }} />
        )}
        {view === "dashboard" && <Dashboard me={me} isOwner={isOwner} isManager={isManager} quotes={visibleQuotes} users={users} settings={settings}
          onOpen={(q) => { setActiveQuote(q); setView("edit"); }} onPreview={setPreviewQuote} onNew={() => setView("new")} onReceipt={(q) => setReceiptId(q.id)} onUpdate={upsertQuote} notify={notify}
          onDelete={async (q) => {
            if (!window.confirm("Permanently delete quote " + q.quoteNo + " for " + (q.clientName || "this client") + "?\n\nThis erases it from the database. It cannot be undone and leaves no record of what was quoted.\n\nIf you only want it out of the way, cancel and use Void instead.")) return;
            if (!window.confirm("Last check — delete " + q.quoteNo + " forever?")) return;
            try {
              await deleteQuote(q.id);
              logActivity(me.name, "Permanently deleted quote", q.quoteNo);
              notify(`Quote ${q.quoteNo} deleted`);
            } catch (e) { warn("delete quote")(e); notify(t("Could not delete that quote.")); }
          }} />}

        {(view === "new" || view === "edit") && (
          <QuoteForm key={activeQuote ? activeQuote.id : "new"} me={me} isOwner={isOwner} isManager={isManager} settings={settings} notify={notify} existing={view === "edit" ? activeQuote : null}
            onAutosave={upsertQuote}
            onSave={async (q, opts) => {
              await upsertQuote(q, opts);
              notify(q.status === "draft" ? t("Draft saved — visible to the owner")
                : q.status === "approved" ? t("Quote saved & approved")
                : q.status === "changes" ? t("Sent back to ") + ((users[q.createdBy] && users[q.createdBy].name) || t("the associate"))
                : q.status === "void" ? t("Quote voided")
                : t("Quote submitted for review"));
              setView("dashboard"); setActiveQuote(null);
              // "Approve & create PDF" lands straight on the finished document.
              if (opts && opts.preview) setPreviewQuote(q);
            }}
            onPreview={setPreviewQuote} onCancel={() => { setView("dashboard"); setActiveQuote(null); }} />
        )}

        {view === "team" && isManager && <TeamView quotes={Object.values(quotes)} users={users} settings={settings} me={me}
          onUpdateQuote={upsertQuote} onSaveUsers={saveUsers} onDeleteUser={deleteUser} onDeleteQuote={deleteQuote} onSaveSettings={saveSettings} onPreview={setPreviewQuote}
          onOpen={(q) => { setActiveQuote(q); setView("edit"); }} notify={notify} onReceipt={(q) => setReceiptId(q.id)} />}

        {view === "receipts" && isManager && <ReceiptsView quotes={Object.values(quotes)} settings={settings} onReceipt={(q) => setReceiptId(q.id)} />}
        {view === "admin" && !TENANT && isOwner && <AdminView notify={notify} openCid={adminOpen} />}
        {view === "settings" && isOwner && <SettingsView settings={settings} quotes={quotes} billing={billing} notify={notify} onBilling={setBilling} onSave={async (s) => { try { await saveSettings(s); notify(t("Settings saved")); } catch (e) { notify(e.message || t("Couldn't save settings. Try again.")); } }} />}
      </main>

      {IS_PLAY_APP && <nav className="siq-mobile-nav" aria-label={t("Main navigation")}>
        {navItems.map(([key, label]) => <button key={key} aria-current={(view === key || (key === "new" && view === "edit")) ? "page" : undefined} onClick={() => { setView(key); setActiveQuote(null); window.scrollTo(0, 0); }}>
          <span aria-hidden="true">{({ dashboard: "▦", new: "+", team: "✓", receipts: "▤", settings: "⚙" })[key]}</span>
          <span>{key === "dashboard" ? t("Home") : key === "team" ? t("Review") : t(label)}</span>
        </button>)}
      </nav>}
      {previewQuote && <PreviewModal quote={previewQuote} settings={settings} users={users} me={me} onSign={saveSignature} onClose={() => setPreviewQuote(null)} />}
      {receiptId && quotes[receiptId] && <ReceiptModal quote={quotes[receiptId]} settings={settings} me={me} notify={notify} onSave={upsertQuote} onClose={() => setReceiptId("")} />}
      {helpOpen && <HelpModal me={me} notify={notify} onClose={() => setHelpOpen(false)} onReview={() => { setHelpOpen(false); setReviewOpen(true); }} />}
      {(reviewOpen || askReview) && <ReviewModal me={me} notify={notify} onClose={() => { setReviewOpen(false); setAskedReview(true); try { localStorage.setItem("siq_asked_review_" + (TENANT || ""), "1"); } catch {} }} />}
      {(planOpen || showLastQuoteAlert) && <PlanModal billing={billing} isOwner={isOwner} lastQuote={showLastQuoteAlert && !planOpen} notify={notify} onClose={() => { setPlanOpen(false); dismissLastQuote(); }} />}

      {toast && <div style={{ position: "fixed", bottom: 20, left: "50%", transform: "translateX(-50%)", background: BRAND.navy, color: BRAND.goldBright, padding: "10px 22px", borderRadius: 99, fontWeight: 600, fontSize: 14, boxShadow: "0 6px 20px rgba(0,0,0,0.25)", zIndex: 60 }}>{toast}</div>}
    </div>
  );
}

/* ================= AWAITING OWNER APPROVAL ================= */
function PendingApproval({ profile, onSignOut }) {
  const declined = profile && profile.declined === true;
  return (
    <div className="min-h-screen flex items-center justify-center px-4" style={{ background: BRAND.navy }}>
      <div className="w-full" style={{ maxWidth: 440 }}>
        <div className="text-center mb-6">
          <div style={{ display: "inline-flex", width: 56, height: 56, background: BRAND.gold, borderRadius: 12, alignItems: "center", justifyContent: "center", fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 700, fontSize: 28, color: BRAND.navy }}>SI</div>
          <h1 style={{ color: "#fff", fontFamily: "'Barlow Condensed', sans-serif", fontSize: 34, fontWeight: 700, letterSpacing: "0.08em", margin: "12px 0 2px" }}>{PRODUCT.toUpperCase()}</h1>
        </div>
        <div style={{ background: "#fff", borderRadius: 14, padding: 28, textAlign: "center" }}>
          <div style={{ fontSize: 40, marginBottom: 6 }}>{declined ? "🔒" : "⏳"}</div>
          <h2 style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: 25, fontWeight: 700, color: BRAND.navy, letterSpacing: "0.04em", marginBottom: 10 }}>
            {declined ? t("ACCESS TURNED OFF") : t("WAITING FOR APPROVAL")}
          </h2>
          <p style={{ fontSize: 14, color: BRAND.sub, lineHeight: 1.55 }}>
            {declined
              ? t("This account no longer has access. Contact the owner if you think that's a mistake.")
              : t("Your account was created and the owner has been notified. Once it's approved you'll be able to build quotes — this page unlocks on its own, no need to sign in again.")}
          </p>
          <div style={{ background: BRAND.paper, borderRadius: 10, padding: "12px 14px", marginTop: 16, fontSize: 13, color: BRAND.ink }}>
            <div style={{ fontWeight: 700 }}>{profile && profile.name}</div>
            <div style={{ color: BRAND.sub }}>{profile && profile.email}</div>
          </div>
          <div className="mt-4"><Btn kind="ghost" onClick={onSignOut}>{t("Sign out")}</Btn></div>
        </div>
        {!TENANT && <p style={{ color: "rgba(255,255,255,0.6)", fontSize: 12, textAlign: "center", marginTop: 14 }}>
          {COMPANY.name} · {COMPANY.area}
        </p>}
      </div>
    </div>
  );
}

/* ================= CLOUD AUTH (Firebase) ================= */
function CloudAuth({ gate }) {
  const startCompany = ALLOW_COMPANY_SIGNUP && /[?&]start\b/.test(window.location.search);
  const [mode, setMode] = useState(startCompany ? "company" : "login");
  const [company, setCompany] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("");
  const [replyMode, setReplyMode] = useState("auto");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [code, setCode] = useState("");
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setErr(""); setMsg(""); setBusy(true);
    try {
      if (mode === "login") {
        await fbAuth.signInWithEmailAndPassword(email.trim(), pw);
        logActivity(email.trim(), "Signed in");
      } else if (mode === "company") {
        /* A new company: owner account, the company, its settings and its
           team code, all in one go. */
        if (!company.trim()) throw new Error("Enter your company name.");
        if (!name.trim()) throw new Error("Enter your full name.");
        if (pw.length < 6) throw new Error("Choose a password of at least 6 characters.");
        signupInFlight = (async () => {
          const cred = await fbAuth.createUserWithEmailAndPassword(email.trim(), pw);
          await cred.user.updateProfile({ displayName: name.trim() });
          const uidNew = cred.user.uid;
          const cid = "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
          const now = new Date().toISOString();
          const teamCode = initialsOf(company) + "-" + Math.random().toString(36).slice(2, 6).toUpperCase();
          const b = db.batch();
          const cref = db.collection("companies").doc(cid);
          b.set(cref, Object.assign({ name: company.trim(), ownerUid: uidNew, ownerEmail: email.trim(), plan: "trial", createdAt: now, trialEnds: new Date(Date.now() + 14 * 864e5).toISOString() }, REF_CODE ? { referredBy: REF_CODE } : {}));
          b.set(db.collection("memberships").doc(uidNew), { companyId: cid, at: now });
          b.set(cref.collection("users").doc(uidNew), { id: uidNew, name: name.trim(), username: email.trim(), email: email.trim(), role: "owner", active: true, createdAt: now });
          b.set(cref.collection("settings").doc("company"), {
            laborRate: 45, overheadPct: 12, targetMargin: 25, minMargin: 15, requireTeamCode: true, teamCode, ingestKey: randomKey(),
            leadReplyMode: replyMode === "none" ? "manual" : replyMode, usesThumbtack: replyMode !== "none",
            leadSetup: { done: replyMode === "none" },
            profile: { name: company.trim(), phone: phone.trim(), email: email.trim(), area: city.trim(), cities: "", tag: "Licensed & Insured", signer: name.trim().split(/\s+/)[0], site: "", logo: "" },
          });
          b.set(db.collection("joincodes").doc(teamCode), { companyId: cid, companyName: company.trim() });
          await b.commit();
        })();
        try { await signupInFlight; } finally { signupInFlight = null; }
      } else {
        if (!name.trim()) throw new Error("Enter your full name.");
        if (!gate) throw new Error("Still connecting — try again in a moment.");
        /* A team code from another company sends you to that company. */
        const typed = code.trim().toUpperCase();
        let joinCo = null;
        if (typed) {
          try { const j = await db.collection("joincodes").doc(typed).get(); if (j.exists) joinCo = Object.assign({ code: typed }, j.data()); } catch {}
        }
        if (joinCo) {
          signupInFlight = (async () => {
            const cred = await fbAuth.createUserWithEmailAndPassword(email.trim(), pw);
            await cred.user.updateProfile({ displayName: name.trim() });
            const now = new Date().toISOString();
            const b = db.batch();
            b.set(db.collection("memberships").doc(cred.user.uid), { companyId: joinCo.companyId, joinCode: joinCo.code, at: now });
            b.set(db.collection("companies").doc(joinCo.companyId).collection("users").doc(cred.user.uid), {
              id: cred.user.uid, name: name.trim(), username: email.trim(), email: email.trim(), role: "associate", active: false, createdAt: now,
            });
            await b.commit();
          })();
          try { await signupInFlight; } finally { signupInFlight = null; }
          setBusy(false);
          return;
        }
        if (gate.requireTeamCode && typed !== String(gate.teamCode || "").toUpperCase())
          throw new Error("Invalid team code. Ask the owner for the current code.");
        const isTheOwner = email.trim().toLowerCase() === OWNER_EMAIL.toLowerCase();
        const cred = await fbAuth.createUserWithEmailAndPassword(email.trim(), pw);
        await cred.user.updateProfile({ displayName: name.trim() });
        await db.collection("users").doc(cred.user.uid).set({
          id: cred.user.uid, name: name.trim(), username: email.trim(), email: email.trim(),
          role: isTheOwner ? "owner" : "associate",
          // Associates start locked until the owner approves them.
          active: isTheOwner, createdAt: new Date().toISOString(),
        });
        if (isTheOwner) logActivity(name.trim(), "Created account");
      }
    } catch (e) {
      setErr((e.message || "Something went wrong.").replace("Firebase: ", "").replace(/\(auth.*\)\.?/, "").trim());
    }
    setBusy(false);
  };

  const resetPw = async () => {
    setErr(""); setMsg("");
    if (!email.trim()) return setErr(t("Enter your email address first, then tap this again."));
    try { await fbAuth.sendPasswordResetEmail(email.trim()); setMsg(t("Password reset link sent. Check your email.")); }
    catch (e) { setErr((e.message || "Could not send reset email.").replace("Firebase: ", "")); }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4" style={{ background: BRAND.navy }}>
      <div className="w-full" style={{ maxWidth: 420 }}>
        <div style={{ textAlign: "right", marginBottom: 8 }}><LangSwitch dark /></div>
        <div className="text-center mb-6">
          <div style={{ display: "inline-flex", width: 56, height: 56, background: BRAND.gold, borderRadius: 12, alignItems: "center", justifyContent: "center", fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 700, fontSize: 28, color: BRAND.navy }}>SI</div>
          <h1 style={{ color: "#fff", fontFamily: "'Barlow Condensed', sans-serif", fontSize: 34, fontWeight: 700, letterSpacing: "0.08em", margin: "12px 0 2px" }}>{PRODUCT.toUpperCase()}</h1>
          <p style={{ color: BRAND.goldBright, fontSize: 13, letterSpacing: "0.08em" }}>{mode === "company" ? t("FAST QUOTES AND LEADS WINNER · FREE TRIAL: 7 QUOTES") : t("FAST QUOTES AND LEADS WINNER")}</p>
        </div>
        <div style={{ background: "#fff", borderRadius: 14, padding: 26 }}>
          {mode === "company" && <React.Fragment>
            <h2 style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: 22, fontWeight: 700, color: BRAND.navy, marginBottom: 4 }}>{t("START YOUR COMPANY ACCOUNT")}</h2>
            <p style={{ fontSize: 13, color: BRAND.sub, marginBottom: 14 }}>{t("Photo-to-quote AI, branded PDF quotes with your name and logo, and a lead inbox — set up in two minutes. Free for 14 days or 7 quotes, whichever comes first. No card needed to start.")}</p>
            {REF_CODE && <div style={{ background: "#E2F2E9", color: BRAND.green, borderRadius: 8, padding: "9px 12px", fontSize: 13.5, fontWeight: 700, marginBottom: 14 }}>{t("Referred by a friend: you get 25% off your first paid month.")}</div>}
            <Field label={t("Company name")}><input style={inputStyle} value={company} onChange={(e) => setCompany(e.target.value)} placeholder={t("e.g. Lone Star Remodeling LLC")} /></Field>
            <div className="grid grid-cols-2 gap-x-3">
              <Field label={t("Business phone")}><input style={inputStyle} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="(281) 000-0000" /></Field>
              <Field label={t("City, State")}><input style={inputStyle} value={city} onChange={(e) => setCity(e.target.value)} placeholder={t("Katy, TX")} /></Field>
            </div>
            <Field label={t("Thumbtack leads")} hint={t("You'll connect your Thumbtack account in the next step — it takes about 5 minutes.")}>
              <select style={inputStyle} value={replyMode} onChange={(e) => setReplyMode(e.target.value)}>
                <option value="auto">{t("Yes — auto-reply to new leads (fastest)")}</option>
                <option value="manual">{t("Yes — let me review each reply first")}</option>
                <option value="none">{t("I don't use Thumbtack")}</option>
              </select>
            </Field>
          </React.Fragment>}
          {(mode === "register" || mode === "company") && <Field label={mode === "company" ? "Your full name" : "Full name"}><input style={inputStyle} value={name} onChange={(e) => setName(e.target.value)} placeholder={t("e.g. Stephanie Snead")} /></Field>}
          <Field label={t("Email")}><input type="email" autoComplete="email" style={inputStyle} type="email" autoCapitalize="none" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t("you@email.com")} /></Field>
          <Field label={t("Password")} hint={mode === "register" ? "At least 6 characters." : null}>
            <input style={inputStyle} type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="••••••••" />
          </Field>
          {mode === "register" && <Field label={t("Team code")} hint={t("Provided by your company's owner.")}><input style={inputStyle} value={code} onChange={(e) => setCode(e.target.value)} placeholder={t("ABC-XXXX")} /></Field>}
          {mode === "register" && <div style={{ background: "#FBF3DE", color: BRAND.amber, borderRadius: 8, padding: "10px 12px", fontSize: 12.5, fontWeight: 600, marginBottom: 12 }}>{t("New accounts need the owner's approval before you can build quotes.")}</div>}
          {err && <div style={{ color: BRAND.red, fontSize: 13, fontWeight: 600, marginBottom: 12 }}>{err}</div>}
          {msg && <div style={{ color: BRAND.green, fontSize: 13, fontWeight: 600, marginBottom: 12 }}>{msg}</div>}
          <Btn kind="gold" onClick={submit} disabled={busy}>{busy ? t("Please wait…") : mode === "login" ? t("Sign in") : mode === "company" ? t("Start free trial") : t("Create account")}</Btn>
          {!IS_PLAY_APP && <button onClick={() => { setMode(mode === "login" ? "register" : "login"); setErr(""); setMsg(""); }}
            style={{ display: "block", marginTop: 14, background: "none", border: "none", color: BRAND.navySoft, fontSize: 13, cursor: "pointer", textDecoration: "underline", padding: 0 }}>
            {mode === "login" ? t("New team member? Create your profile") : t("Already have an account? Sign in")}
          </button>}
          {ALLOW_COMPANY_SIGNUP && mode !== "company" && (
            <button onClick={() => { setMode("company"); setErr(""); setMsg(""); }}
              style={{ display: "block", marginTop: 8, background: "none", border: "none", color: BRAND.sub, fontSize: 12, cursor: "pointer", textDecoration: "underline", padding: 0 }}>{t("Own a contracting business? Start your company's free trial")}</button>
          )}
          {mode === "login" && (
            <button onClick={resetPw} style={{ display: "block", marginTop: 8, background: "none", border: "none", color: BRAND.sub, fontSize: 12, cursor: "pointer", textDecoration: "underline", padding: 0 }}>{t("Forgot your password? Email me a reset link")}</button>
          )}
        </div>
      </div>
    </div>
  );
}

/* ================= LOCAL AUTH (offline mode) ================= */
function Auth({ users, settings, onSaveUsers, onLogin }) {
  const firstUser = Object.keys(users).length === 0;
  const [mode, setMode] = useState(firstUser ? "register" : "login");
  const [msgPending, setMsgPending] = useState(false);
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [pin, setPin] = useState("");
  const [code, setCode] = useState("");
  const [err, setErr] = useState("");
  const [recovery, setRecovery] = useState("");
  const [mode2, setMode2] = useState("closed");
  const hasRecoveryKey = !!settings.recoveryKey;

  const doRecover = async () => {
    setErr("");
    const entry = recovery.trim().toUpperCase();
    if (hasRecoveryKey) {
      if (entry !== String(settings.recoveryKey).toUpperCase()) return setErr(t("That recovery key doesn't match."));
      const owner = Object.values(users).find((x) => x.role === "owner");
      if (!owner) return setErr(t("No owner account found."));
      if (pin.length < 4) return setErr(t("Enter the new PIN you want (at least 4 digits) in the PIN field above."));
      const next = Object.assign({}, users);
      next[owner.id] = Object.assign({}, owner, { pinHash: hashPin(pin) });
      await onSaveUsers(next);
      logActivity(owner.name, "Owner PIN reset via recovery key");
      setErr("");
      onLogin(next[owner.id]);
    } else {
      if (entry !== "RESET-JTPRO") return setErr(t("Type RESET-JTPRO exactly to erase and start over."));
      if (!window.confirm("This erases ALL accounts and quotes on this device and starts fresh. Continue?")) return;
      await sSet("jtpq:users", {});
      await sSet("jtpq:quotes", {});
      await sSet("jtpq:activity", []);
      await sessionClear();
      window.location.reload();
    }
  };

  const submit = async () => {
    setErr("");
    const uname = username.trim().toLowerCase();
    if (mode === "login") {
      const u = Object.values(users).find((x) => x.username === uname);
      if (!u || u.pinHash !== hashPin(pin)) return setErr(t("Username or PIN doesn't match."));
      if (u.active !== true) return setErr(u.declined
        ? t("This account has been turned off. Contact the owner.")
        : t("This account is waiting for the owner to approve it."));
      onLogin(u);
    } else {
      if (!name.trim() || !uname || pin.length < 4) return setErr(t("Enter your name, a username, and a PIN of at least 4 digits."));
      if (Object.values(users).some((x) => x.username === uname)) return setErr(t("That username is taken."));
      if (!firstUser && settings.requireTeamCode && code.trim().toUpperCase() !== settings.teamCode) return setErr(t("Invalid team code. Ask the owner for the current code."));
      // The first account is the owner and is live immediately. Everyone
      // after that waits for the owner to approve them.
      const u = { id: uid(), name: name.trim(), username: uname, pinHash: hashPin(pin), role: firstUser ? "owner" : "associate", active: !!firstUser, createdAt: new Date().toISOString() };
      const next = Object.assign({}, users); next[u.id] = u;
      await onSaveUsers(next);
      if (!firstUser) { setMode("login"); setErr(""); return setMsgPending(true); }
      onLogin(u);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4" style={{ background: BRAND.navy }}>
      <div className="w-full" style={{ maxWidth: 420 }}>
        <div style={{ textAlign: "right", marginBottom: 8 }}><LangSwitch dark /></div>
        <div className="text-center mb-6">
          <div style={{ display: "inline-flex", width: 56, height: 56, background: BRAND.gold, borderRadius: 12, alignItems: "center", justifyContent: "center", fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 700, fontSize: 28, color: BRAND.navy }}>JT</div>
          <h1 style={{ color: "#fff", fontFamily: "'Barlow Condensed', sans-serif", fontSize: 34, fontWeight: 700, letterSpacing: "0.08em", margin: "12px 0 2px" }}>{t("JTPROQUOTES")}</h1>
          <p style={{ color: BRAND.goldBright, fontSize: 13, letterSpacing: "0.08em" }}>{t("PROFESSIONAL QUOTES · JTPROCONSTRUCTION LLC")}</p>
        </div>
        <div style={{ background: "#fff", borderRadius: 14, padding: 26 }}>
          {firstUser && <div style={{ background: "#FBF3DE", color: BRAND.amber, padding: "10px 14px", borderRadius: 8, fontSize: 13, fontWeight: 600, marginBottom: 16 }}>{t("First account setup — this account becomes the Owner account.")}</div>}
          {mode === "register" && <Field label={t("Full name")}><input style={inputStyle} value={name} onChange={(e) => setName(e.target.value)} placeholder={t("e.g. Stephanie Snead")} /></Field>}
          <Field label={t("Username")}><input style={inputStyle} value={username} onChange={(e) => setUsername(e.target.value)} placeholder={t("username")} autoCapitalize="none" /></Field>
          <Field label={t("PIN")} hint={t("At least 4 digits — you'll use it to sign in.")}><input style={inputStyle} type="password" inputMode="numeric" value={pin} onChange={(e) => setPin(e.target.value)} placeholder="••••" /></Field>
          {mode === "register" && !firstUser && settings.requireTeamCode && <Field label={t("Team code")} hint={t("Provided by the owner. Keeps outsiders from creating accounts.")}><input style={inputStyle} value={code} onChange={(e) => setCode(e.target.value)} placeholder={t("JTPRO-XXXX")} /></Field>}
          {err && <div style={{ color: BRAND.red, fontSize: 13, fontWeight: 600, marginBottom: 12 }}>{err}</div>}
          {msgPending && <div style={{ background: "#FBF3DE", color: BRAND.amber, borderRadius: 8, padding: "10px 12px", fontSize: 13, fontWeight: 600, marginBottom: 12 }}>{t("Account created. The owner has to approve it before you can sign in.")}</div>}
          <Btn kind="gold" onClick={submit}>{mode === "login" ? t("Sign in") : t("Create account")}</Btn>
          {!firstUser && (
            <button onClick={() => { setMode(mode === "login" ? "register" : "login"); setErr(""); }}
              style={{ display: "block", marginTop: 14, background: "none", border: "none", color: BRAND.navySoft, fontSize: 13, cursor: "pointer", textDecoration: "underline" }}>
              {mode === "login" ? t("New associate? Create your profile") : t("Already have an account? Sign in")}
            </button>
          )}
          {!firstUser && mode === "login" && (
            <div style={{ marginTop: 16, borderTop: `1px solid ${BRAND.line}`, paddingTop: 14 }}>
              {mode2 === "closed" ? (
                <button onClick={() => setMode2("open")} style={{ background: "none", border: "none", color: BRAND.sub, fontSize: 12, cursor: "pointer", textDecoration: "underline", padding: 0 }}>{t("Owner: forgot your PIN?")}</button>
              ) : (
                <div>
                  <Field
                    label={hasRecoveryKey ? "Owner recovery key" : "Emergency reset"}
                    hint={hasRecoveryKey
                      ? "Enter your recovery key, plus the new PIN you want in the PIN field above."
                      : "No recovery key was ever set, so the only way back in is a full reset. Type RESET-JTPRO to erase all accounts and quotes on this device and start over. Set a recovery key in Settings afterward so this can't happen again."}>
                    <input style={inputStyle} value={recovery} onChange={(e) => setRecovery(e.target.value)} placeholder={hasRecoveryKey ? "Recovery key" : "RESET-JTPRO"} />
                  </Field>
                  <Btn small kind={hasRecoveryKey ? "gold" : "danger"} onClick={doRecover}>
                    {hasRecoveryKey ? t("Reset my PIN and sign in") : t("Erase everything and start over")}
                  </Btn>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ================= DASHBOARD ================= */
const PERIODS = [["month", "This month"], ["quarter", "This quarter"], ["year", "This year"], ["all", "All time"]];
function inPeriod(iso, p) {
  const d = new Date(iso), n = new Date();
  if (p === "all") return true;
  if (p === "year") return d.getFullYear() === n.getFullYear();
  if (p === "quarter") return d.getFullYear() === n.getFullYear() && Math.floor(d.getMonth() / 3) === Math.floor(n.getMonth() / 3);
  return d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth();
}


function FollowUps({ quotes, settings, onUpdate, onOpen, who, notify }) {
  const now = Date.now();
  const due = quotes.filter((q) => !isVoid(q)).map((q) => ({ q, f: followUpInfo(q, now) })).filter((x) => x.f)
    .sort((a, b) => b.f.daysSince - a.f.daysSince);
  const [open, setOpen] = useState(true);
  if (!due.length) return null;
  const log = async (q, channel) => {
    const at = new Date().toISOString();
    try {
      await onUpdate(Object.assign({}, q, { followUps: (q.followUps || []).concat([{ at, by: who, channel }]), followSnooze: "", updatedAt: at,
        history: (q.history || []).concat([{ at, by: who, action: "Follow-up " + ((q.followUps || []).length + 1) + " sent by " + channel }]) }));
      notify(t("Follow-up logged for ") + (q.clientName || t("client")));
    } catch (e) { notify(t("Couldn't save that — try again.")); }
  };
  const snooze = async (q) => {
    try { await onUpdate(Object.assign({}, q, { followSnooze: new Date(Date.now() + 2 * DAY_MS).toISOString() })); notify(t("Okay, I'll remind you again in 2 days.")); } catch (e) { notify(t("Couldn't save that.")); }
  };
  const stop = async (q) => {
    try { await onUpdate(Object.assign({}, q, { followStop: true })); notify(t("No more reminders for this quote.")); } catch (e) { notify(t("Couldn't save that.")); }
  };
  const phoneOf = (q) => String(q.clientPhone || "").replace(/[^\d+]/g, "");
  return (
    <Card style={{ marginBottom: 20, borderLeft: `4px solid ${BRAND.gold}` }}>
      <div className="flex items-center justify-between flex-wrap gap-2" style={{ cursor: "pointer" }} onClick={() => setOpen(!open)}>
        <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: 22, fontWeight: 700, color: BRAND.navy, letterSpacing: "0.03em" }}>{t("FOLLOW-UPS DUE (")}{due.length})
        </div>
        <div style={{ fontSize: 12.5, color: BRAND.sub }}>{open ? t("Hide") : t("Show")} {t("· quotes sent with no answer yet")}</div>
      </div>
      {open && due.map(({ q, f }) => {
        const total = computeQuote(q, settings).total;
        const msg = followUpText(q, f.stage, total);
        const ph = phoneOf(q);
        const subj = "Your quote from " + COMPANY.name + (q.quoteNo ? " (" + q.quoteNo + ")" : "");
        return (
          <div key={q.id} style={{ borderTop: `1px solid ${BRAND.line}`, marginTop: 10, paddingTop: 10 }}>
            <div style={{ fontSize: 14 }}><b>{q.clientName || t("Client")}</b> · {money(total)} · <span style={{ color: BRAND.sub }}>{q.quoteNo} {t("· sent")} {f.daysSince} {t("day")}{f.daysSince === 1 ? "" : "s"} {t("ago · reminder")} {f.stage} of {FOLLOW_GAPS.length}</span></div>
            <div style={{ fontSize: 13, color: BRAND.sub, margin: "6px 0", fontStyle: "italic" }}>"{msg}"</div>
            <div className="flex gap-2 flex-wrap">
              {ph ? <a href={"sms:" + ph + "?&body=" + encodeURIComponent(msg)} onClick={() => log(q, "text")} style={{ textDecoration: "none" }}><Btn small kind="gold">{t("Text")}</Btn></a> : null}
              {q.clientEmail ? <a href={"mailto:" + q.clientEmail + "?subject=" + encodeURIComponent(subj) + "&body=" + encodeURIComponent(msg)} onClick={() => log(q, "email")} style={{ textDecoration: "none" }}><Btn small kind="gold">{t("Email")}</Btn></a> : null}
              {!ph && !q.clientEmail ? <span style={{ fontSize: 12.5, color: BRAND.amber }}>{t("No phone or email on this quote.")}</span> : null}
              <Btn small kind="ghost" onClick={() => { try { navigator.clipboard.writeText(msg); notify(t("Message copied")); } catch (e) { notify(t("Couldn't copy.")); } }}>{t("Copy")}</Btn>
              <Btn small kind="ghost" onClick={() => log(q, "phone call")}>{t("I called")}</Btn>
              <Btn small kind="ghost" onClick={() => snooze(q)}>{t("Remind in 2 days")}</Btn>
              <Btn small kind="ghost" onClick={() => onOpen(q)}>{t("Open quote")}</Btn>
              <Btn small kind="ghost" onClick={() => stop(q)}>{t("Stop")}</Btn>
            </div>
          </div>
        );
      })}
    </Card>
  );
}

function UpcomingJobs({ quotes, onReceipt }) {
  const today = todayISO();
  const jobs = quotes.filter((q) => q.status === "won" && !isVoid(q) && q.schedule && q.schedule.start && (q.schedule.end || q.schedule.start) >= today)
    .sort((a, b) => a.schedule.start.localeCompare(b.schedule.start)).slice(0, 8);
  if (!jobs.length) return null;
  return (
    <Card style={{ marginBottom: 20, borderLeft: `4px solid ${BRAND.green}` }}>
      <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: 22, fontWeight: 700, color: BRAND.navy, letterSpacing: "0.03em" }}>{t("UPCOMING JOBS")}</div>
      {jobs.map((q) => (
        <div key={q.id} className="flex justify-between items-center gap-2 flex-wrap" style={{ borderTop: `1px solid ${BRAND.line}`, marginTop: 8, paddingTop: 8, fontSize: 14 }}>
          <span><b>{fmtDay2(q.schedule.start)}</b>{q.schedule.end && q.schedule.end !== q.schedule.start ? " – " + fmtDay2(q.schedule.end) : ""} · {q.clientName || t("Client")} · {q.jobTitle || ""}{q.schedule.crew ? " · " + q.schedule.crew : ""}{q.schedule.start === today ? t(" · TODAY") : ""}</span>
          {onReceipt && <Btn small kind="ghost" onClick={() => onReceipt(q)}>{t("Job")}</Btn>}
        </div>
      ))}
    </Card>
  );
}

function Dashboard({ me, isOwner, isManager, quotes, users, settings, onOpen, onPreview, onNew, onDelete, onReceipt, onUpdate, notify }) {
  const [period, setPeriod] = useState("month");
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [recoveryVersion, setRecoveryVersion] = useState(0);
  const recoveries = IS_PLAY_APP ? nativeDrafts(me) : [];

  /* Mark an open quote Won or Declined right from the list. Same fields and
     history entries as the Team & review screen. */
  const who = me ? me.name : "";
  const decide = async (q, status, extra, label) => {
    const at = new Date().toISOString();
    await onUpdate(Object.assign({}, q, extra, { status, decidedAt: at, decidedBy: who, updatedAt: at, history: (q.history || []).concat([{ at, by: who, action: STATUS[status].label }]) }));
    logActivity(who, label, q.quoteNo);
    notify(t("Quote ") + q.quoteNo + ": " + STATUS[status].label);
  };
  const quickWon = async (q) => {
    const quoted = computeQuote(q, settings).total;
    const raw = window.prompt("Quote " + q.quoteNo + " — " + (q.clientName || "client") + " accepted and signed.\n\nQuoted total: " + money(quoted) + "\n\nEnter the final agreed amount. Leave it as it is if the price didn't change.", String(Math.round(quoted * 100) / 100));
    if (raw === null) return;
    const amount = parseFloat(String(raw).replace(/[^0-9.]/g, ""));
    if (!isFinite(amount) || amount < 0) { notify(t("That amount doesn't look right.")); return; }
    try { await decide(q, "won", { finalAmount: Math.round(amount * 100) / 100, outcomeNote: "" }, "Marked won" + (amount !== quoted ? " at " + money(amount) : "")); if (onReceipt) onReceipt(q); }
    catch (e) { notify(t("Couldn't save that — try again.")); }
  };
  const quickLost = async (q) => {
    const reason = window.prompt("Quote " + q.quoteNo + " — " + (q.clientName || "client") + " declined.\n\nWhy? (e.g. price, timing, went with another contractor)");
    if (reason === null) return;
    try { await decide(q, "lost", { outcomeNote: reason.trim(), finalAmount: null }, "Marked declined" + (reason.trim() ? " — " + reason.trim() : "")); }
    catch (e) { notify(t("Couldn't save that — try again.")); }
  };

  // Voided quotes never count toward any figure.
  const totals = useMemo(() => {
    const live = quotes.filter((q) => !isVoid(q));
    // Work written in this period: how much we quoted and how much is still open.
    const written = live.filter((q) => inPeriod(q.createdAt, period));
    let pipeline = 0, sentOut = 0;
    written.forEach((q) => {
      const t = computeQuote(q, settings).total;
      if (OPEN_STATUSES.includes(q.status)) pipeline += t;
      if (["sent", "negotiating", "won"].includes(q.status)) sentOut += t;
    });
    // Money actually booked in this period — dated by when the client signed,
    // not by when the quote was written, and valued at the agreed figure.
    const booked = live
      .filter((q) => q.status === "won" && inPeriod(decidedDate(q), period))
      .reduce((sum, q) => sum + wonValue(q, settings), 0);
    return { pipeline, booked, sentOut, count: written.length };
  }, [quotes, period, settings]);

  /* Voided quotes are excluded from the money figures above, but they still
     belong in the list — otherwise a quote appears to vanish and nobody
     knows what happened to it. */
  const list = quotes
    .filter((q) => inPeriod(q.createdAt, period))
    .filter((q) => filter === "all" || q.status === filter)
    .filter((q) => !IS_PLAY_APP || !search.trim() || [q.clientName, q.quoteNo, q.jobTitle, q.clientAddress, q.clientPhone].join(" ").toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  return (
    <div>
      <div className="flex items-center justify-between flex-wrap gap-3 mb-5">
        <h2 style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: 28, fontWeight: 700, color: BRAND.navy, letterSpacing: "0.03em" }}>
          {isManager ? t("COMPANY OVERVIEW") : t("MY QUOTES")}
        </h2>
        <div className="flex gap-2 items-center flex-wrap">
          <select style={Object.assign({}, inputStyle, { width: "auto", padding: "8px 10px" })} value={period} onChange={(e) => setPeriod(e.target.value)}>
            {PERIODS.map(([k, l]) => <option key={k} value={k}>{t(l)}</option>)}
          </select>
          <Btn kind="gold" onClick={onNew}>{t("+ New quote")}</Btn>
        </div>
      </div>

      <div className="grid grid-cols-2 md-grid-cols-4 gap-3 mb-6">
        {[
          ["Quotes created", totals.count, null],
          ["Estimated pipeline", money(totals.pipeline), "Pending + approved + sent + negotiating"],
          ["Sent to clients", money(totals.sentOut), "Sent + negotiating + won"],
          ["Booked revenue", money(totals.booked), "Won — counted when signed"],
        ].map(([l, v, h]) => (
          <Card key={l} style={{ borderTop: `3px solid ${BRAND.gold}` }}>
            <div style={{ fontSize: 12, textTransform: "uppercase", letterSpacing: "0.08em", color: BRAND.sub, fontWeight: 700 }}>{t(l)}</div>
            <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: 30, fontWeight: 700, color: BRAND.navy, marginTop: 4 }}>{v}</div>
            {h && <div style={{ fontSize: 11, color: BRAND.sub }}>{t(h)}</div>}
          </Card>
        ))}
      </div>

      <UpcomingJobs quotes={quotes} onReceipt={isManager ? onReceipt : null} />
      <FollowUps quotes={quotes} settings={settings} onUpdate={onUpdate} onOpen={onOpen} who={me ? me.name : ""} notify={notify} />

      {IS_PLAY_APP && recoveries.length > 0 && <Card style={{ marginBottom: 16, borderLeft: `4px solid ${BRAND.gold}` }}>
        <h3 style={{ fontSize: 17, fontWeight: 700, color: BRAND.navy }}>{t("EDITS KEPT ON THIS PHONE")}</h3>
        <p style={{ fontSize: 13, marginBottom: 10 }}>{t("Review and save these edits when connected. They have not been confirmed in the cloud.")}</p>
        {recoveries.map((backup) => {
          const current = quotes.find((x) => x.id === backup.quote.id);
          const matches = nativeRevision(current) === backup.baseRevision;
          return <div key={backup.quote.id} style={{ padding: "10px 0", borderTop: `1px solid ${BRAND.line}` }}>
            <strong>{backup.quote.clientName || t("Unnamed client")} · {backup.quote.quoteNo}</strong>
            <div style={{ fontSize: 12, color: BRAND.sub, marginBottom: 6 }}>{matches ? "Device copy saved " + new Date(backup.at).toLocaleString() : t("The cloud quote has changed. Open it and compare before re-entering these edits.")}</div>
            <div className="flex gap-2 flex-wrap">
              {matches && <Btn small kind="gold" onClick={() => onOpen(Object.assign({}, backup.quote, { __mobileBaseRevision: backup.baseRevision }))}>{t("Recover edits")}</Btn>}
              {!matches && current && <Btn small onClick={() => onOpen(current)}>{t("Open current quote")}</Btn>}
              <Btn small kind="ghost" onClick={() => { const blob = new Blob([JSON.stringify(backup.quote, null, 2)], { type: "application/json" }); const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = backup.quote.quoteNo + "-recovery.json"; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000); }}>{t("Export device copy")}</Btn>
              <Btn small kind="ghost" onClick={() => { if (window.confirm("Discard this phone's unsynced copy of " + backup.quote.quoteNo + "?")) { nativeDraftRemove(me, backup.quote.id); setRecoveryVersion(recoveryVersion + 1); } }}>{t("Discard copy")}</Btn>
            </div>
          </div>;
        })}
      </Card>}
      {IS_PLAY_APP && <div className="flex gap-2 items-center mb-3">
        <input aria-label={t("Search quotes")} type="search" style={inputStyle} placeholder={t("Search client, quote, job or address")} value={search} onChange={(e) => setSearch(e.target.value)} />
        {search && <Btn small kind="ghost" onClick={() => setSearch("")}>{t("Clear")}</Btn>}
      </div>}
      {IS_PLAY_APP && search.trim() && <p role="status" style={{ fontSize: 13, color: BRAND.sub, marginBottom: 10 }}>{list.length} {t("matching quote")}{list.length === 1 ? "" : "s"} in {PERIODS.find(([key]) => key === period)[1].toLowerCase()}{t(". Change the period to search older quotes.")}</p>}
      <div className="flex gap-2 mb-3 flex-wrap">
        {["all"].concat(Object.keys(STATUS)).map((k) => (
          <button key={k} onClick={() => setFilter(k)}
            style={{ background: filter === k ? BRAND.navy : "#fff", color: filter === k ? "#fff" : BRAND.sub, border: `1px solid ${BRAND.line}`, padding: "5px 12px", borderRadius: 99, fontSize: 12, fontWeight: 600, cursor: "pointer" }}>
            {k === "all" ? t("All") : STATUS[k].label}
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <Card style={{ textAlign: "center", padding: 40 }}>
          <div style={{ fontSize: 15, color: BRAND.sub }}>{IS_PLAY_APP && (search.trim() || filter !== "all") ? t("No matching quotes. Try another search, status or period.") : t("No quotes here yet. Create your first one — it takes about two minutes.")}</div>
          <div className="mt-4"><Btn kind="gold" onClick={onNew}>{t("Create a quote")}</Btn></div>
        </Card>
      ) : (
        <div className="flex flex-col gap-2">
          {list.map((q) => {
            const c = computeQuote(q, settings);
            return (
              <Card key={q.id} style={isVoid(q) ? { padding: 14, opacity: 0.6, background: "#FAF9F6" } : { padding: 14 }}>
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div style={{ minWidth: 200 }}>
                    <div style={{ fontWeight: 700, fontSize: 15, textDecoration: isVoid(q) ? "line-through" : "none" }}>{q.quoteNo} · {q.clientName || t("Unnamed client")}</div>
                    <div style={{ fontSize: 13, color: BRAND.sub }}>{q.jobTitle || q.category} · {fmtDate(q.createdAt)}{isManager && users[q.createdBy] ? ` · by ${users[q.createdBy].name}` : ""}</div>
                    {q.fromInbox && <div style={{ fontSize: 11.5, color: BRAND.gold, marginTop: 3, fontWeight: 700, letterSpacing: "0.04em" }}>{t("FROM A LEAD EMAIL")}{q.leadSource ? " · " + String(q.leadSource).toUpperCase() : ""} — {q.aiDrafted ? t("AI-drafted, review & send reply") : t("needs pricing")}</div>}
                    {!q.fromInbox && q.aiDrafted && q.status === "draft" && <div style={{ fontSize: 11.5, color: BRAND.gold, marginTop: 3, fontWeight: 700, letterSpacing: "0.04em" }}>{t("AI-DRAFTED")}{q.aiDraft ? " · " + String(q.aiDraft.confidence).toUpperCase() + " CONFIDENCE" : ""}</div>}
                    {q.reviewNote && q.status === "changes" && <div style={{ fontSize: 12, color: BRAND.red, marginTop: 3 }}>{t("Owner note:")} {q.reviewNote}</div>}
                    {isVoid(q) && <div style={{ fontSize: 12, color: "#7A6A55", marginTop: 3, fontWeight: 600 }}>{t("Voided")}{q.voidedBy ? " by " + q.voidedBy : ""}{q.voidReason ? " — " + q.voidReason : ""} {t("· does not count toward any total")}</div>}
                    {isDecided(q) && !isVoid(q) && (
                      <div style={{ fontSize: 12, color: BRAND.sub, marginTop: 3 }}>
                        {q.status === "won" ? t("Won") : t("Declined")} {fmtDate(decidedDate(q))}{q.decidedBy ? " · recorded by " + q.decidedBy : ""}
                        {q.status === "won" && typeof q.finalAmount === "number" && q.finalAmount !== c.total
                          ? " · agreed at " + money(q.finalAmount) + " (quoted " + money(c.total) + ")" : ""}
                        {q.outcomeNote ? " — " + q.outcomeNote : ""}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-3 flex-wrap">
                    <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: 22, fontWeight: 700, color: BRAND.navy, textDecoration: isVoid(q) ? "line-through" : "none" }}>{money(q.status === "won" ? wonValue(q, settings) : c.total)}</div>
                    <Badge status={q.status} />
                    <Btn small kind="ghost" onClick={() => onPreview(q)}>{t("Preview")}</Btn>
                    {q.status === "won" && isManager && onReceipt && <Btn small kind="gold" onClick={() => onReceipt(q)}>{paymentsOf(q).length ? t("Receipts") : t("Receipt")}</Btn>}
                    {isManager && onUpdate && ["approved", "sent", "negotiating"].includes(q.status) && <Btn small kind="gold" onClick={() => quickWon(q)}>{t("Won")}</Btn>}
                    {isManager && onUpdate && ["approved", "sent", "negotiating"].includes(q.status) && <Btn small kind="ghost" onClick={() => quickLost(q)}>{t("Declined")}</Btn>}
                    {(q.createdBy === me.id || isManager) && !isVoid(q) && <Btn small kind="ghost" onClick={() => onOpen(q)}>{t("Open")}</Btn>}
                    {isOwner && onDelete && <Btn small kind="danger" onClick={() => onDelete(q)}>{t("Delete")}</Btn>}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ================= AI QUOTE ASSISTANT =================
   Take photos on site (or upload them), paste the customer's message, and it
   drafts the whole quote: what needs doing, a detailed scope, crew and days,
   materials at cost, questions for the client, and a first reply.

   The drafting runs in /api/ai-quote on the server, because the API key must
   never be in this file — index.html is public.

   What keeps it honest:
   - The AI never picks the price. It sizes the labor and lists materials at
     cost; the company's own rate, overhead and margin make the price, the same
     formula as a hand-built quote.
   - Every size is labelled: the customer's words, estimated from a photo, or
     assumed. Estimates from photos are for a first reply — verify with a tape
     before the quote is approved.
   - Everything lands as a draft and goes through the normal approval. */

/* The database refuses any quote over 1 MiB, and the small photo copies live
   inside the quote. Before every save: keep one copy of each photo (retrying an
   AI draft used to attach the same photos again), then shrink the copies a step
   at a time until the quote fits. A quote that had grown too big to save is
   repaired the next time it is saved. */
const QUOTE_BYTES_BUDGET = 900000;
const quoteBytes = (q) => { const s = JSON.stringify(q); try { return new Blob([s]).size; } catch { return s.length; } };
const SHRUNK_THUMBS = new Map();
function reencodeThumb(dataUrl, maxEdge, quality) {
  const key = maxEdge + "|" + quality + "|" + dataUrl.length + "|" + dataUrl.slice(-48);
  if (SHRUNK_THUMBS.has(key)) return Promise.resolve(SHRUNK_THUMBS.get(key));
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const s = Math.min(1, maxEdge / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(img.width * s)); c.height = Math.max(1, Math.round(img.height * s));
        const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
        const out = c.toDataURL("image/jpeg", quality);
        const best = out.length < dataUrl.length ? out : dataUrl;
        SHRUNK_THUMBS.set(key, best); resolve(best);
      } catch (e) { resolve(dataUrl); }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}
async function fitQuoteForSave(q) {
  const atts = (q && q.attachments) || [];
  if (!atts.length) return q;
  const keep = [], idMap = {}, byThumb = {};
  for (const a of atts) {
    const first = a && a.thumb ? byThumb[a.thumb] : null;
    if (first) {
      idMap[a.id] = first.id;
      if (a.show) first.show = true;
      if (!first.url && a.url) { first.url = a.url; first.path = a.path; }
      continue;
    }
    const c = Object.assign({}, a);
    if (a && a.thumb) byThumb[a.thumb] = c;
    keep.push(c);
  }
  let out = q;
  if (keep.length !== atts.length) {
    out = Object.assign({}, q, {
      attachments: keep,
      assessment: (q.assessment || []).map((x) => (x && x.attId && idMap[x.attId] ? Object.assign({}, x, { attId: idMap[x.attId] }) : x)),
    });
  }
  for (const [edge, quality] of [[320, 0.55], [260, 0.5], [200, 0.45]]) {
    if (quoteBytes(out) <= QUOTE_BYTES_BUDGET) return out;
    const smaller = await Promise.all(out.attachments.map(async (a) => (a && typeof a.thumb === "string" && a.thumb.startsWith("data:image")
      ? Object.assign({}, a, { thumb: await reencodeThumb(a.thumb, edge, quality) }) : a)));
    out = Object.assign({}, out, { attachments: smaller });
  }
  if (quoteBytes(out) > QUOTE_BYTES_BUDGET) throw new Error(t("This quote has too many photos to save. Remove a few photos and try again."));
  return out;
}

/* Phones produce 4 MB photos; the request body has to stay small, and a job
   photo still shows everything that matters at ~1280px. */
function shrinkImage(file, maxEdge) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onerror = () => reject(new Error("Could not read that file."));
    fr.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("That file isn't an image we can read. (iPhone HEIC photos: set Camera → Formats → Most Compatible, or take the photo from here.)"));
      img.onload = () => {
        const scale = Math.min(1, maxEdge / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const cv = document.createElement("canvas");
        cv.width = w; cv.height = h;
        const ctx = cv.getContext("2d");
        ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = cv.toDataURL("image/jpeg", 0.8);
        /* A small copy is kept inside the quote itself. It means the photos show
           on the quote and in the PDF even when Firebase Storage isn't set up,
           and the PDF never has to fetch an image from another site. */
        const ts = Math.min(1, 320 / Math.max(img.width, img.height));
        const tc = document.createElement("canvas");
        tc.width = Math.max(1, Math.round(img.width * ts)); tc.height = Math.max(1, Math.round(img.height * ts));
        const tx = tc.getContext("2d"); tx.fillStyle = "#fff"; tx.fillRect(0, 0, tc.width, tc.height);
        tx.drawImage(img, 0, 0, tc.width, tc.height);
        const thumb = tc.toDataURL("image/jpeg", 0.55);
        resolve({ name: file.name || "photo.jpg", mediaType: "image/jpeg", data: dataUrl.split(",")[1], dataUrl, thumb });
      };
      img.src = fr.result;
    };
    fr.readAsDataURL(file);
  });
}

const dataUrlToBlob = (dataUrl) => {
  const [head, b64] = dataUrl.split(",");
  const mime = (head.match(/:(.*?);/) || [null, "image/jpeg"])[1];
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
};

/* Re-encode an embedded thumb data URL down to the current standard (max
   edge 320px, JPEG 0.55, white background — the same output shrinkImage
   produces for new photos). Used on save to heal quotes written before
   that standard existed. Rejects on any failure; callers keep the
   original thumb, so a photo is never dropped. */
function reshrinkThumb(dataUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onerror = () => reject(new Error("Could not decode that photo."));
    img.onload = () => {
      try {
        const scale = Math.min(1, 320 / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const cv = document.createElement("canvas");
        cv.width = w; cv.height = h;
        const ctx = cv.getContext("2d");
        ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        resolve(cv.toDataURL("image/jpeg", 0.55));
      } catch (e) { reject(e); }
    };
    img.src = dataUrl;
  });
}

/* The reply never states one firm figure off a photo — it gives a range whose
   width follows how sure the draft is. Mirrors priceRange in api/_lib.js. */
const RANGE_BY_CONFIDENCE = { high: [0.95, 1.08], medium: [0.9, 1.15], low: [0.85, 1.3] };
function priceRange(total, confidence) {
  const [lo, hi] = RANGE_BY_CONFIDENCE[confidence] || RANGE_BY_CONFIDENCE.medium;
  const r50 = (n) => Math.max(50, Math.round(n / 50) * 50);
  const f = (n) => "$" + r50(n).toLocaleString("en-US");
  return f(total * lo) + "–" + f(total * hi);
}
/* "Price to win" — mirrors priceToWin in api/_lib.js. Sets the margin so the
   quote lands ~5% under the low end of what local contractors typically
   charge, but never below the minimum margin in Settings. */
function marketFor(q, market) {
  if (!market) return null;
  const labor = isLaborOnly(q);
  const low = labor ? market.laborOnlyLow : market.withMaterialsLow;
  const high = labor ? market.laborOnlyHigh : market.withMaterialsHigh;
  return low ? { low, high: high || low } : null;
}
function priceToWin(q, settings, market) {
  const s = settings || {};
  const m = marketFor(q, market);
  if (!m) return null;
  const c = computeQuote(Object.assign({}, q, { discountPct: 0 }), s);
  if (!(c.totalCost > 0)) return null;
  const floor = Number(s.minMargin != null ? s.minMargin : 15);
  let margin = (1 - c.totalCost / (m.low * 0.95)) * 100;
  let note;
  if (margin < floor) { margin = floor; note = "Can't beat the typical low price at your " + floor + "% minimum margin — priced at the minimum."; }
  else { margin = Math.min(margin, 45); note = "Priced about 5% under the local low end (" + money(m.low).replace(".00", "") + "–" + money(m.high).replace(".00", "") + ")."; }
  return { marginPct: Math.round(margin * 10) / 10, discountPct: 0, note };
}

/* The "starting at" figure for a first message: the low end of the range. */
function priceFrom(total, confidence) {
  const [lo] = RANGE_BY_CONFIDENCE[confidence] || RANGE_BY_CONFIDENCE.medium;
  return "$" + Math.max(50, Math.round((total * lo) / 50) * 50).toLocaleString("en-US");
}
function renderReply(template, total, confidence, laborOnly, market) {
  let t = String(template || "");
  // Mirrors api/_lib.js: the market line only shows when we're at or under it.
  const lo = market ? (laborOnly ? market.laborOnlyLow : market.withMaterialsLow) : 0;
  const hi = market ? (laborOnly ? market.laborOnlyHigh : market.withMaterialsHigh) : 0;
  const r50 = (n) => "$" + (Math.round(n / 50) * 50).toLocaleString("en-US");
  if (lo && total <= (hi || lo)) t = t.split("{{MARKET_RANGE}}").join(r50(lo) + "–" + r50(hi || lo));
  else t = t.split("\n").filter((line) => !line.includes("{{MARKET_RANGE}}")).join("\n").split("{{MARKET_RANGE}}").join("");
  const tag = laborOnly ? " for labor" : "";
  return t.split("{{PRICE_RANGE}}").join(priceRange(total, confidence) + tag).split("{{PRICE_FROM}}").join(priceFrom(total, confidence) + tag);
}

/* A photo on a quote may have a full-size copy in Storage (url), a small copy
   kept in the quote itself (thumb), or both. */
/* Remote photos go through our own /api/img when a PDF is drawn, because the
   PDF renderer can only paint images served from this site. */
const pdfSrc = (u) => (/^https:\/\/firebasestorage\.googleapis\.com\//.test(u || "") ? "/api/img?u=" + encodeURIComponent(u) : u);

/* The PDF library is ~900 KB, so it loads only the first time someone makes a PDF. */
let html2pdfLoading = null;
function loadHtml2pdf() {
  if (window.html2pdf) return Promise.resolve(window.html2pdf);
  if (!html2pdfLoading) {
    html2pdfLoading = new Promise((resolve, reject) => {
      const sc = document.createElement("script");
      sc.src = IS_PLAY_APP ? "./vendor/html2pdf.bundle.min.js" : "https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js";
      sc.onload = () => resolve(window.html2pdf);
      sc.onerror = () => { html2pdfLoading = null; reject(new Error("Couldn't load the PDF maker. Check your connection.")); };
      document.head.appendChild(sc);
    });
  }
  return html2pdfLoading;
}

async function nativePdfDocument(element) {
  if (!IS_PLAY_APP || !window.SIQ_PDF_IMAGE) return element;
  const clone = element.cloneNode(true);
  await Promise.all(Array.from(clone.querySelectorAll("img")).map(async (image) => {
    const source = image.getAttribute("src") || "";
    if (source.startsWith("/api/img?u=")) image.src = await window.SIQ_PDF_IMAGE(source);
  }));
  return clone;
}

const attSrc = (a) => (a && (a.url || a.thumb)) || "";
const findingPhoto = (f, quote) => (f && f.photoUrl) || (f && f.attId ? attSrc(((quote && quote.attachments) || []).find((x) => x.id === f.attId)) : "");

const PRIORITY = {
  urgent: { label: t("Urgent"), color: BRAND.red, bg: "#F9E5E3" },
  recommended: { label: t("Recommended"), color: BRAND.amber, bg: "#FBF3DE" },
  cosmetic: { label: t("Cosmetic"), color: BRAND.sub, bg: "#ECEEF1" },
};
const SOURCE_COLOR = { "customer stated": BRAND.green, "estimated from photo": BRAND.amber, "assumed": BRAND.red };

const MAX_PHOTOS = 8;

/* ---------- Property lookup ----------
   From the job address: map, drive time from base, roof size and pitch
   (satellite), Street View, flood zone and county lot facts. The facts
   are saved on the quote; the two pictures are kept in memory only (they
   are too big for the quote record) and fetched again when needed. */
const PROPERTY_PICS = {}; // address -> { streetView, satellite, streetViewDate }
const sameAddr = (a, b) => String(a || "").trim().toLowerCase() === String(b || "").trim().toLowerCase();
/* Drive time is from wherever the associate is. First choice: this phone's
   location (asked once; the browser remembers the answer). Otherwise a
   starting address they typed, kept on this device. Otherwise the company
   base, on the server. */
const START_KEY = "jtpq.startFrom";
const getStartFrom = () => { try { return localStorage.getItem(START_KEY) || ""; } catch { return ""; } };
const setStartFrom = (v) => { try { v ? localStorage.setItem(START_KEY, v) : localStorage.removeItem(START_KEY); } catch {} };
function hereNow() {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null);
    const t = setTimeout(() => resolve(null), 7000);
    try {
      navigator.geolocation.getCurrentPosition(
        (pos) => { clearTimeout(t); resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude, label: t("your location") }); },
        () => { clearTimeout(t); resolve(null); },
        { enableHighAccuracy: false, timeout: 6500, maximumAge: 10 * 60 * 1000 }
      );
    } catch { clearTimeout(t); resolve(null); }
  });
}
async function startOrigin() {
  const typed = getStartFrom();
  if (typed) return { address: typed };
  return await hereNow(); // null → server uses the company base
}
async function fetchProperty(address) {
  if (!fbAuth || !fbAuth.currentUser) throw new Error("Sign in again to look up the property.");
  const idToken = await fbAuth.currentUser.getIdToken();
  const origin = await startOrigin();
  const r = await fetch("/api/property", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ idToken, address, origin }) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(data.error || "Property lookup failed."); e.status = r.status; throw e; }
  const p = data.property;
  PROPERTY_PICS[address.trim().toLowerCase()] = { streetView: p.streetView || "", satellite: p.satellite || "", streetViewDate: p.streetViewDate || "" };
  // What goes on the quote: facts only, plus the address typed (to spot edits).
  return Object.assign({}, p, { streetView: "", satellite: "", query: address.trim() });
}
const propertyPics = (p) => (p && PROPERTY_PICS[String(p.query || "").trim().toLowerCase()]) || null;

/* "Starting from" — blank means use this phone's location. */
function StartFrom() {
  const [v, setV] = useState(getStartFrom());
  const [edit, setEdit] = useState(false);
  if (!edit) return (
    <div style={{ fontSize: 12, color: BRAND.sub, marginTop: 6 }}>{t("Drive time from")} {v ? <b>{v}</b> : t("your phone's location")} · <a href="#" onClick={(e) => { e.preventDefault(); setEdit(true); }} style={{ color: BRAND.navySoft, fontWeight: 600 }}>{t("change")}</a>
    </div>
  );
  return (
    <div style={{ display: "flex", gap: 6, marginTop: 6, alignItems: "center", flexWrap: "wrap" }}>
      <input style={Object.assign({}, inputStyle, { flex: "1 1 180px", padding: "6px 10px", fontSize: 13 })} value={v} onChange={(e) => setV(e.target.value)} placeholder={t("Leave blank to use your location")} />
      <Btn small kind="ghost" onClick={() => { setStartFrom(v.trim()); setEdit(false); }}>{t("Save")}</Btn>
    </div>
  );
}

function PropertyPanel({ q, locked, onProperty }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [, bump] = useState(0);
  const p = q.property;
  const stale = p && !sameAddr(p.query, q.clientAddress);
  const pics = propertyPics(p);
  const run = async () => {
    setErr(""); setBusy(true);
    try { onProperty(await fetchProperty(q.clientAddress)); bump((n) => n + 1); }
    catch (e) { setErr(e.message); }
    setBusy(false);
  };
  if (!q.clientAddress || q.clientAddress.trim().length < 6) {
    return p ? null : <div style={{ fontSize: 12, color: BRAND.sub, marginTop: -4 }}>{t("Add the job address to look up the property — roof size, drive time, flood zone.")}</div>;
  }
  const row = (label, value) => value ? <div style={{ display: "flex", gap: 8, fontSize: 13, padding: "3px 0" }}><span style={{ color: BRAND.sub, minWidth: 92 }}>{label}</span><span style={{ color: BRAND.ink, fontWeight: 600 }}>{value}</span></div> : null;
  return (
    <div style={{ border: "1px solid " + BRAND.line, borderRadius: 10, padding: 12, background: "#FBFAF6", marginTop: 4 }}>
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: "0.06em", color: BRAND.sub, fontWeight: 700 }}>{t("📍 Property")} {p && !stale ? "· " + (p.precise ? "found" : "approximate") : ""}</div>
        {!locked && <Btn small kind="ghost" disabled={busy} onClick={run}>{busy ? t("Looking up…") : p ? (stale ? t("Address changed — look up again") : (pics ? t("Refresh") : t("Show pictures"))) : t("Look up property")}</Btn>}
      </div>
      {err && <div style={{ color: BRAND.red, fontSize: 12.5, marginTop: 6 }}>{err}</div>}
      {p && (
        <div style={{ marginTop: 8, opacity: stale ? 0.55 : 1 }}>
          {row(t("Address"), p.address)}
          {p.drive && row(t("Drive"), "~" + p.drive.minutes + t(" min · ") + p.drive.miles + t(" mi from ") + p.drive.from)}
          {p.roof && row(t("Roof"), p.roof.sqft.toLocaleString() + " sq ft · " + p.roof.squares + t(" squares · ") + p.roof.faces + t(" faces · pitch ") + p.roof.pitch + (p.roof.steep ? t(" (steep)") : ""))}
          {p.roof && p.roof.footprintSqft > 0 && row(t("Footprint"), "~" + p.roof.footprintSqft.toLocaleString() + " sq ft" + (p.roof.imageryDate ? t(" · imagery ") + p.roof.imageryDate : ""))}
          {p.parcel && row(t("Lot"), (p.parcel.use ? p.parcel.use + " · " : "") + (p.parcel.lotSqft ? p.parcel.lotSqft.toLocaleString() + " sq ft" : "") + (p.parcel.acres ? " (" + p.parcel.acres.toFixed(2) + " ac)" : ""))}
          {p.flood && row(t("Flood zone"), p.flood.zone + (p.flood.highRisk ? t(" — high risk (check permit rules)") : ""))}
          {!p.roof && p.precise && <div style={{ fontSize: 12, color: BRAND.sub }}>{t("No satellite roof data for this address.")}</div>}
          {pics && (pics.streetView || pics.satellite) && (
            <div className="grid grid-cols-2 gap-2" style={{ marginTop: 8 }}>
              {pics.streetView && <figure style={{ margin: 0 }}><img src={pics.streetView} alt={t("Street View")} style={{ width: "100%", borderRadius: 8, display: "block" }} /><figcaption style={{ fontSize: 11, color: BRAND.sub }}>{t("Street View")}{pics.streetViewDate ? " · " + pics.streetViewDate : ""}</figcaption></figure>}
              {pics.satellite && <figure style={{ margin: 0 }}><img src={pics.satellite} alt={t("Satellite")} style={{ width: "100%", borderRadius: 8, display: "block" }} /><figcaption style={{ fontSize: 11, color: BRAND.sub }}>{t("Satellite")}</figcaption></figure>}
            </div>
          )}
          <div style={{ display: "flex", gap: 12, marginTop: 6, fontSize: 12.5 }}>
            <a href={p.mapUrl} target="_blank" rel="noopener" style={{ color: BRAND.navySoft, fontWeight: 600 }}>{t("Open in Google Maps")}</a>
            {p.parcel && p.parcel.link && <a href={p.parcel.link} target="_blank" rel="noopener" style={{ color: BRAND.navySoft, fontWeight: 600 }}>{t("County record")}</a>}
          </div>
          <StartFrom />
          <div style={{ fontSize: 11, color: BRAND.sub, marginTop: 4 }}>{t("The AI uses these when drafting. Satellite measurements are estimates — confirm on site.")}</div>
        </div>
      )}
    </div>
  );
}

/* The photos and notes put into the AI assistant are kept on this device, per
   quote, until a draft is applied. If a draft doesn't finish (no credits, the
   app closed, the phone locked) reopening the quote brings the assistant back
   with everything still in it. IndexedDB, because photos are too big for
   localStorage; if it isn't available the assistant simply works as before. */
const aiInputStore = (() => {
  let dbp = null;
  const open = () => dbp || (dbp = new Promise((res, rej) => {
    try {
      const r = indexedDB.open("siq-ai-input", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("inputs");
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    } catch (e) { rej(e); }
  }));
  const run = (mode, fn) => open().then((db) => new Promise((res, rej) => {
    const tx = db.transaction("inputs", mode);
    const req = fn(tx.objectStore("inputs"));
    tx.oncomplete = () => res(req && req.result);
    tx.onerror = () => rej(tx.error);
  }));
  return {
    get: (k) => run("readonly", (st) => st.get(k)).catch(() => null),
    set: (k, v) => run("readwrite", (st) => st.put(v, k)).catch(() => {}),
    del: (k) => run("readwrite", (st) => st.delete(k)).catch(() => {}),
  };
})();

function AiAssistant({ me, q, settings, disabled, onApplyDraft, onApplyLead, onStartJob, onProperty, notify }) {
  const [open, setOpen] = useState(false);
  /* The AI draft runs on the server and is saved to aiJobs/<id> as it goes,
     so locking the phone or switching apps mid-draft loses nothing: the app
     picks the result up from the database when it's back (and a phone alert
     says it's ready). `job` is the one being waited on or reviewed. */
  const [job, setJob] = useState(null); // { id, attIds }
  const [found, setFound] = useState(null); // a finished draft from a previous visit
  /* A draft the person asked for goes straight onto the quote when it lands —
     no extra tap. (Drafts were finishing and then sitting unused, leaving the
     quote on its generic starting scope.) */
  const autoRef = useRef(false);
  const wakeRef = useRef(null);
  const [text, setText] = useState("");
  const [photos, setPhotos] = useState([]);
  const [busy, setBusy] = useState(null); // "draft" | "read" | "apply" | null
  const [secs, setSecs] = useState(0);
  const [err, setErr] = useState("");
  const [draft, setDraft] = useState(null);
  const camRef = useRef(null);
  const fileRef = useRef(null);
  const [restored, setRestored] = useState(false);
  const inputReady = useRef(false);
  const inputKey = "ai:" + (TENANT || "") + ":" + ((me && me.id) || "") + ":" + q.id;

  /* Back on a quote whose AI draft didn't finish: reopen the assistant with the
     photos and notes from last time. */
  useEffect(() => {
    if (!q.id) return;
    let alive = true;
    inputReady.current = false;
    aiInputStore.get(inputKey).then((v) => {
      if (!alive || !v) return;
      const ph = Array.isArray(v.photos) ? v.photos.filter((x) => x && x.data).slice(0, MAX_PHOTOS) : [];
      const tx = typeof v.text === "string" ? v.text : "";
      if (!ph.length && !tx.trim()) return;
      setPhotos((cur) => (cur.length ? cur : ph));
      setText((cur) => cur || tx);
      setRestored(true);
      setOpen(true);
    }).finally(() => { if (alive) inputReady.current = true; });
    return () => { alive = false; };
  }, [q.id]);

  /* Keep what's in the assistant as it changes; empty means nothing to keep. */
  useEffect(() => {
    if (!inputReady.current || !q.id) return;
    const h = setTimeout(() => {
      if (photos.length || text.trim()) aiInputStore.set(inputKey, { text, photos, at: Date.now() });
      else aiInputStore.del(inputKey);
    }, 400);
    return () => clearTimeout(h);
  }, [text, photos]);

  useEffect(() => {
    if (!busy || busy === "apply") return;
    setSecs(0);
    const t = setInterval(() => setSecs((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [busy]);

  const addFiles = async (fileList) => {
    setErr("");
    const picked = Array.from(fileList || []).filter((f) => f && ((f.type && f.type.indexOf("image/") === 0) || /\.(jpe?g|png|webp|gif|heic)$/i.test(f.name || "")));
    if (!picked.length) return;
    const room = MAX_PHOTOS - photos.length;
    if (room <= 0) return setErr(MAX_PHOTOS + t(" photos is the limit. Remove one first."));
    try {
      const shrunk = [];
      for (const f of picked.slice(0, room)) shrunk.push(await shrinkImage(f, 1280));
      setPhotos((p) => p.concat(shrunk));
      if (picked.length > room) setErr(t("Only the first ") + room + t(" were added — ") + MAX_PHOTOS + t(" is the limit."));
    } catch (e) { setErr(e.message || t("Couldn't read that image.")); }
  };

  const onPaste = (e) => {
    const items = (e.clipboardData && e.clipboardData.items) || [];
    const files = [];
    for (const it of items) if (it.kind === "file") { const f = it.getAsFile(); if (f) files.push(f); }
    if (files.length) { e.preventDefault(); addFiles(files); }
  };
  const onDrop = (e) => { e.preventDefault(); addFiles(e.dataTransfer && e.dataTransfer.files); };

  const token = async () => {
    if (!fbAuth || !fbAuth.currentUser) throw new Error("This needs the cloud version. Sign in again.");
    return fbAuth.currentUser.getIdToken();
  };

  /* What's already typed on the quote helps the draft — a job title or a
     description the estimator wrote on site is better than any guess. */
  const context = () => {
    const bits = [];
    if (q.jobTitle) bits.push("Job title on the quote: " + q.jobTitle);
    if (q.category && q.scopeEdited) bits.push("Category chosen: " + q.category);
    if (q.description) bits.push("Description on the quote: " + q.description);
    if (q.clientAddress) bits.push("Job address: " + q.clientAddress);
    return bits.join("\n");
  };

  /* Keep the screen awake while drafting, where the phone allows it. */
  const holdScreen = async () => {
    try { if (navigator.wakeLock && !wakeRef.current) wakeRef.current = await navigator.wakeLock.request("screen"); } catch {}
  };
  const releaseScreen = () => { try { wakeRef.current && wakeRef.current.release(); } catch {} wakeRef.current = null; };

  const sendJob = async (j, body) => {
    const r = await fetch("/api/ai-quote", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      const e = new Error(data.error || (r.status === 413 ? "Those photos are too large together. Send fewer." : "That didn't work. Try again."));
      e.server = true; throw e;
    }
    return data;
  };

  const runDraft = async () => {
    setErr(""); setDraft(null); setFound(null);
    if (!text.trim() && !photos.length && !context()) return setErr(t("Add at least one photo or describe the job first."));
    autoRef.current = true;
    setBusy("draft");
    holdScreen();
    const j = { id: uid() + uid(), attIds: [] };
    try {
      // Photos go onto the quote first, so they survive even a full reload.
      if (onStartJob) j.attIds = onStartJob(photos);
      setJob(j);
      const idToken = await token();
      const body = {
        idToken, jobId: j.id, quoteId: q.id, quoteNo: q.quoteNo, attIds: j.attIds,
        text: [text.trim(), context()].filter(Boolean).join("\n\n"),
        images: photos.map((s) => ({ mediaType: s.mediaType, data: s.data })),
      };
      // Look the property up first (quietly skipped if it isn't switched on).
      let prop = q.property && sameAddr(q.property.query, q.clientAddress) ? q.property : null;
      if (q.clientAddress && q.clientAddress.trim().length >= 6 && (!prop || !propertyPics(prop))) {
        try { prop = await fetchProperty(q.clientAddress); if (onProperty) onProperty(prop); } catch (e) { /* draft without it */ }
      }
      if (prop) {
        const pics = propertyPics(prop) || {};
        const photoChars = body.images.reduce((t, im) => t + im.data.length, 0);
        // Leave the pictures off if the photos already fill the upload.
        body.property = photoChars < 3200000 ? Object.assign({}, prop, { streetView: pics.streetView || "", satellite: pics.satellite || "" }) : prop;
      }
      j.body = body;
      const data = await sendJob(j, body);
      setDraft(data.draft); setBusy(null); releaseScreen();
      logActivity(me.name, "Drafted a quote with AI (" + photos.length + " photo" + (photos.length === 1 ? "" : "s") + ")", q.quoteNo);
    } catch (e) {
      if (e.server) { setErr(e.message); setBusy(null); releaseScreen(); setJob(null); return; }
      /* The connection dropped — usually the screen locked or the app went
         to the background. The server keeps working; wait for its result. */
      setBusy("waiting");
    }
  };

  /* Asks the server about a draft job (it keeps the results, so nothing
     depends on this phone having stayed connected). */
  const jobApi = async (payload) => {
    const idToken = await token();
    const r = await fetch("/api/ai-job", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(Object.assign({ idToken }, payload)) });
    return r.ok ? r.json().catch(() => ({})) : {};
  };

  /* While a job is out, check on it every few seconds and the moment the
     app comes back on screen. */
  useEffect(() => {
    if (!job || !CLOUD) return;
    let stop = false, resent = false;
    const started = Date.now();
    const check = async () => {
      if (stop || document.hidden) return;
      try {
        const { job: x } = await jobApi({ jobId: job.id });
        if (stop) return;
        if (x && x.status === "done" && x.draft) {
          setDraft((cur) => cur || x.draft); setBusy((b) => (b === "draft" || b === "waiting" ? null : b)); releaseScreen(); stop = true;
        } else if (x && x.status === "error") {
          setErr(x.error || t("The AI draft failed. Try again.")); setBusy(null); releaseScreen(); stop = true;
        } else if (!x && !resent && job.body && Date.now() - started > 20000) {
          /* The request never reached the server (the phone locked while it
             was still uploading) — send it again now we're back. */
          resent = true;
          job.body.idToken = await token();
          const data = await sendJob(job, job.body);
          setDraft((cur) => cur || data.draft); setBusy(null); stop = true;
        }
      } catch (e) { if (e && e.server) { setErr(e.message); setBusy(null); stop = true; } }
    };
    const t = setInterval(check, 4000);
    const onVis = () => { if (!document.hidden) check(); };
    document.addEventListener("visibilitychange", onVis);
    return () => { stop = true; clearInterval(t); document.removeEventListener("visibilitychange", onVis); };
  }, [job && job.id]);

  /* Back on this quote later? Offer any draft that finished while away. */
  useEffect(() => {
    if (!CLOUD || !me || !q.id) return;
    let alive = true;
    jobApi({ quoteId: q.id }).then((res) => {
      const latest = res && res.job;
      if (!alive || !latest) return;
      if (latest.status === "done" && latest.draft && !latest.applied) {
        // Never applied and the quote is still on its starting scope: apply it now.
        if (!q.aiDrafted && !hasRealWork() && !disabled) {
          autoRef.current = true;
          setOpen(true); setJob({ id: latest.id, attIds: latest.attIds || [] }); setDraft(latest.draft);
        } else setFound(latest);
      }
      else if (latest.status === "running" && Date.now() - new Date(latest.startedAt || latest.at).getTime() < 5 * 60000) {
        autoRef.current = true;
        setOpen(true); setJob({ id: latest.id, attIds: latest.attIds || [] }); setBusy("waiting");
      }
      // The last try failed or never finished: say why, so it can be fixed and re-run.
      else if (!latest.applied && Date.now() - new Date(latest.at || latest.startedAt).getTime() < 7 * 864e5) {
        setErr(latest.status === "error"
          ? (latest.error || t("The last AI draft didn't finish. Try again."))
          : t("The last AI draft didn't finish. Try again."));
      }
    }).catch(warn("ai jobs"));
    return () => { alive = false; };
  }, [q.id]);

  /* The cheap path: just lift the client's details out of a lead screenshot. */
  const runRead = async () => {
    setErr("");
    if (!text.trim() && !photos.length) return setErr(t("Add the lead screenshot or paste its text first."));
    setBusy("read");
    try {
      const idToken = await token();
      const r = await fetch("/api/read-lead", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken, text, images: photos.slice(0, 3).map((s) => ({ mediaType: s.mediaType, data: s.data })) }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || "That didn't work. Try again.");
      onApplyLead(data.fields, false, photos);
      logActivity(me.name, "Read a lead from a screenshot", q.quoteNo);
      aiInputStore.del(inputKey); setRestored(false);
      reset();
    } catch (e) { setErr(e.message || t("That didn't work. Try again.")); }
    setBusy(null);
  };

  const reset = () => { autoRef.current = false; setOpen(false); setDraft(null); setPhotos([]); setText(""); setErr(""); setJob(null); setFound(null); releaseScreen(); };

  /* Work someone typed by hand (not the standard starting steps or an
     earlier AI draft) — only then do we ask before replacing it. */
  function hasRealWork() {
    const tmpl = new Set([].concat(...Object.values(SCOPE_TEMPLATES)));
    return (q.items || []).some((it) => !it.ai && String(it.desc || "").trim())
      || (q.scopeItems || []).some((x) => x.on && String(x.text || "").trim() && !x.ai && !tmpl.has(x.text));
  }

  const apply = async () => {
    if (!draft) return;
    if (hasRealWork() && !window.confirm("Replace the scope, materials and crew already on this quote with the AI draft?\n\nClient details you've typed are kept.")) return;
    setBusy("apply");
    const j = job;
    try {
      onApplyDraft(draft, j && j.attIds && j.attIds.length ? [] : photos, j ? j.attIds : []);
      if (j && j.id) jobApi({ jobId: j.id, applied: true }).catch(warn("mark applied"));
      aiInputStore.del(inputKey); setRestored(false);
      reset();
    }
    catch (e) { setErr(e.message || t("Couldn't apply the draft.")); }
    setBusy(null);
  };

  useEffect(() => {
    if (draft && autoRef.current && !disabled && busy !== "apply") { autoRef.current = false; apply(); }
  }, [draft]);

  if (!CLOUD) return null;

  const label = { fontSize: 11, textTransform: "uppercase", letterSpacing: "0.06em", color: BRAND.sub, fontWeight: 700, marginBottom: 4 };
  const box = { background: "#fff", border: `1px solid ${BRAND.line}`, borderRadius: 8, padding: 12, marginBottom: 10 };

  // Preview the price exactly as the quote will compute it.
  const preview = draft ? computeQuote({
    crew: draft.labor.crew, days: draft.labor.days, hoursPerDay: draft.labor.hoursPerDay,
    laborRate: q.laborRate, overheadPct: q.overheadPct, marginPct: q.marginPct, discountPct: q.discountPct,
    pricingMode: q.pricingMode,
    items: draft.materials.map((m) => ({ qty: m.qty, price: m.unitCost })),
  }, settings) : null;
  /* What "Use this draft" will do to the price: land just under the market. */
  const previewQ = draft ? {
    crew: draft.labor.crew, days: draft.labor.days, hoursPerDay: draft.labor.hoursPerDay,
    laborRate: q.laborRate, overheadPct: q.overheadPct, marginPct: q.marginPct, discountPct: 0,
    pricingMode: q.pricingMode, items: draft.materials.map((m) => ({ qty: m.qty, price: m.unitCost })),
  } : null;
  const win = draft ? priceToWin(previewQ, settings, draft.market) : null;
  const winTotal = win ? computeQuote(Object.assign({}, previewQ, { marginPct: win.marginPct }), settings).total : (preview ? preview.total : 0);
  const mk = draft ? marketFor(q, draft.market) : null;

  return (
    <div style={{ border: `1.5px dashed ${BRAND.gold}`, borderRadius: 10, padding: 14, marginBottom: 16, background: "#FDFBF4" }}>
      {!open && found ? (
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div style={{ flex: "1 1 240px" }}>
            <div style={{ fontWeight: 700, color: BRAND.green, fontSize: 15 }}>{t("✅ Your AI draft is ready")}</div>
            <div style={{ fontSize: 12.5, color: BRAND.sub, marginTop: 2 }}>{found.draft.jobTitle || found.draft.category} {t("— it finished while you were away.")}</div>
          </div>
          <Btn small kind="gold" disabled={disabled} onClick={() => { setOpen(true); setJob({ id: found.id, attIds: found.attIds || [] }); setDraft(found.draft); setFound(null); }}>{t("Review draft")}</Btn>
        </div>
      ) : !open ? (
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div style={{ flex: "1 1 260px" }}>
            <div style={{ fontWeight: 700, color: BRAND.navy, fontSize: 15 }}>{t("AI quote from photos or a lead")}</div>
            <div style={{ fontSize: 12.5, color: BRAND.sub, marginTop: 2 }}>{t("Snap the job site or upload photos, paste the customer's Thumbtack message, and get the work detected, scoped and priced as a draft — with the questions to ask and a reply ready to send.")}</div>
          </div>
          <Btn small kind="gold" onClick={() => setOpen(true)} disabled={disabled}>{photos.length || text.trim() ? t("Continue") : t("Start")}</Btn>
        </div>
      ) : (
        <div onPaste={onPaste} onDrop={onDrop} onDragOver={(e) => e.preventDefault()}>
          <div className="flex items-center justify-between mb-3">
            <div style={{ fontWeight: 700, color: BRAND.navy, fontSize: 15 }}>{t("AI quote assistant")}</div>
            <div className="flex items-center gap-3">
              {!busy && !draft && (photos.length > 0 || text.trim()) && (
                <button onClick={() => { if (window.confirm(t("Remove these photos and notes from the assistant? Photos already on the quote stay on it."))) { aiInputStore.del(inputKey); setRestored(false); reset(); } }}
                  style={{ background: "none", border: "none", color: BRAND.sub, fontSize: 13, cursor: "pointer", textDecoration: "underline" }}>{t("Start over")}</button>
              )}
              <button onClick={() => { setOpen(false); setErr(""); setRestored(false); releaseScreen(); }} disabled={!!busy}
                style={{ background: "none", border: "none", color: BRAND.sub, fontSize: 13, cursor: "pointer", textDecoration: "underline" }}>{t("Close")}</button>
            </div>
          </div>
          {restored && !draft && !busy && (
            <div style={{ fontSize: 12.5, color: BRAND.green, background: "#EEF6EE", borderRadius: 8, padding: "8px 10px", marginBottom: 10 }}>
              {t("Picked up where you left off — your photos and notes are still here. Fix anything, then draft again.")}
            </div>
          )}

          {!draft && (
            <div>
              <div style={label}>{t("Job photos · lead screenshots (")}{photos.length}/{MAX_PHOTOS})</div>
              <div className="flex gap-2 flex-wrap items-center mb-2">
                {photos.map((s, i) => (
                  <div key={i} style={{ position: "relative" }}>
                    <img src={s.dataUrl} alt={"Photo " + (i + 1)} style={{ width: 72, height: 72, objectFit: "cover", borderRadius: 6, border: `1px solid ${BRAND.line}` }} />
                    <span style={{ position: "absolute", left: 3, bottom: 3, background: "rgba(11,31,58,0.8)", color: "#fff", fontSize: 10, fontWeight: 700, borderRadius: 4, padding: "0 4px" }}>{i + 1}</span>
                    <button onClick={() => setPhotos(photos.filter((_, j) => j !== i))} aria-label={t("Remove photo")}
                      style={{ position: "absolute", top: -6, right: -6, width: 22, height: 22, borderRadius: 99, border: "none", background: BRAND.red, color: "#fff", fontSize: 13, cursor: "pointer", fontWeight: 700 }}>×</button>
                  </div>
                ))}
              </div>
              <div className="flex gap-2 flex-wrap mb-2">
                <Btn small kind="primary" onClick={() => camRef.current && camRef.current.click()} disabled={photos.length >= MAX_PHOTOS || !!busy}>{t("📷 Take photo")}</Btn>
                <Btn small kind="ghost" onClick={() => fileRef.current && fileRef.current.click()} disabled={photos.length >= MAX_PHOTOS || !!busy}>{t("Upload photos")}</Btn>
                <input ref={camRef} type="file" accept="image/*" capture="environment" style={{ display: "none" }}
                  onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
                <input ref={fileRef} type="file" accept="image/*" multiple style={{ display: "none" }}
                  onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
              </div>
              <div style={{ fontSize: 11.5, color: BRAND.sub, marginBottom: 12 }}>{t("Wide shots for context, close-ups of the damage. Something of known size in frame (a door, an outlet, a tape measure) makes sizes far more accurate. You can also paste or drag images here.")}</div>

              <Field label={t("Customer's message and your notes")} hint={t("Paste the Thumbtack request, and add anything you know — measurements, the finish they want, access, timing.")}>
                <textarea style={Object.assign({}, inputStyle, { minHeight: 100, resize: "vertical" })} value={text}
                  onChange={(e) => setText(e.target.value)} placeholder={"e.g. Thumbtack: \"Need the hallway ceiling fixed after a roof leak, about 10x4 ft stain…\"\nMy notes: roof already repaired, attic insulation wet."} />
              </Field>

              {err && <div style={{ color: BRAND.red, fontSize: 13, fontWeight: 600, marginBottom: 10 }}>{err}</div>}
              {busy === "waiting" ? (
                <div style={{ background: BRAND.navy, color: "#fff", borderRadius: 8, padding: "12px 14px", fontSize: 13.5 }}>
                  <strong style={{ color: BRAND.goldBright }}>{t("Still drafting on our server…")}</strong> {t("It keeps going even if your screen turns off or you switch apps. The draft will appear here as soon as it's ready, and you'll get a phone alert if alerts are on.")}</div>
              ) : busy === "draft" ? (
                <div style={{ background: BRAND.navy, color: "#fff", borderRadius: 8, padding: "12px 14px", fontSize: 13.5 }}>
                  <strong style={{ color: BRAND.goldBright }}>{t("Drafting…")}</strong> <span style={{ opacity: 0.85 }}>{t("(safe to lock your phone — it finishes on our server)")}</span> {secs < 8 ? t("Looking at the photos") : secs < 20 ? t("Identifying the work and sizing it") : secs < 40 ? t("Writing the scope and pricing materials") : t("Almost there — detailed jobs take up to a minute or two")} · {secs}s
                </div>
              ) : (
                <div className="flex gap-2 flex-wrap items-center">
                  <Btn kind="gold" onClick={runDraft} disabled={!!busy}>{t("Detect work & draft quote")}</Btn>
                  <Btn small kind="ghost" onClick={runRead} disabled={!!busy}>{busy === "read" ? t("Reading…") : t("Just fill client details")}</Btn>
                </div>
              )}
            </div>
          )}

          {draft && (
            <div>
              <div style={Object.assign({}, box, { borderLeft: `4px solid ${draft.confidence === "high" ? BRAND.green : draft.confidence === "medium" ? BRAND.amber : BRAND.red}` })}>
                <div className="flex justify-between items-baseline flex-wrap gap-2">
                  <div>
                    <div style={{ fontWeight: 700, color: BRAND.navy, fontSize: 16 }}>{draft.jobTitle || draft.category}</div>
                    <div style={{ fontSize: 12.5, color: BRAND.sub }}>{draft.category} {t("· crew of")} {draft.labor.crew} · {draft.labor.days} {t("day")}{draft.labor.days === 1 ? "" : "s"} · {draft.materials.length} {t("material lines")}</div>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: 28, fontWeight: 700, color: BRAND.navy }}>{money(winTotal)}</div>
                    {mk && <div style={{ fontSize: 11.5, color: BRAND.green, fontWeight: 700 }}>{t("Market")} {money(mk.low).replace(".00", "")}–{money(mk.high).replace(".00", "")}{win ? " · " + win.marginPct + "% margin" : ""}</div>}
                    <div style={{ fontSize: 11.5, color: BRAND.sub }}>{t("Reply says \"starts at just")} {priceFrom(winTotal, draft.confidence)}"</div>
                  </div>
                </div>
                <div style={{ fontSize: 12.5, marginTop: 8, fontWeight: 600, color: draft.confidence === "high" ? BRAND.green : draft.confidence === "medium" ? BRAND.amber : BRAND.red }}>
                  {draft.confidence.toUpperCase()} {t("CONFIDENCE —")} {draft.confidenceReason}{draft.needsSiteVisit ? t(" · Site visit recommended before a firm price.") : ""}
                </div>
                {draft.projectSummary && <div style={{ fontSize: 13, marginTop: 8, color: BRAND.ink }}>{draft.projectSummary}</div>}
              </div>

              {draft.findings.length > 0 && (
                <div style={box}>
                  <div style={label}>{t("What it found (")}{draft.findings.length})</div>
                  {draft.findings.map((f, i) => (
                    <div key={i} className="flex gap-2 items-start" style={{ marginBottom: 8 }}>
                      {f.photo > 0 && photos[f.photo - 1]
                        ? <img src={photos[f.photo - 1].dataUrl} alt="" style={{ width: 46, height: 46, objectFit: "cover", borderRadius: 5, flexShrink: 0 }} />
                        : <div style={{ width: 46, height: 46, borderRadius: 5, background: BRAND.paper, flexShrink: 0 }} />}
                      <div>
                        <div style={{ fontSize: 13.5, fontWeight: 700 }}>
                          {f.title} <span style={{ fontSize: 10.5, fontWeight: 700, color: PRIORITY[f.priority].color, background: PRIORITY[f.priority].bg, borderRadius: 99, padding: "1px 7px", marginLeft: 4 }}>{PRIORITY[f.priority].label}</span>
                        </div>
                        <div style={{ fontSize: 12.5, color: BRAND.sub }}>{f.detail}{f.photo > 0 ? " (photo " + f.photo + ")" : ""}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div style={box}>
                <div style={label}>{t("Scope of work —")} {draft.scope.filter((x) => x.on).length} {t("steps included,")} {draft.scope.filter((x) => !x.on).length} {t("standard steps left unticked")}</div>
                {draft.scope.map((x, i) => (
                  <div key={i} className="flex gap-2 items-start" style={{ fontSize: 13, lineHeight: 1.5, marginBottom: 3, opacity: x.on ? 1 : 0.5 }}>
                    <span style={{ flexShrink: 0, width: 16, color: x.on ? BRAND.green : BRAND.sub, fontWeight: 700 }}>{x.on ? "✓" : "–"}</span>
                    <span style={{ textDecoration: x.on ? "none" : "line-through" }}>{x.text}{!x.standard && x.on ? <span style={{ fontSize: 10.5, color: BRAND.gold, fontWeight: 700, marginLeft: 6 }}>{t("JOB-SPECIFIC")}</span> : null}</span>
                  </div>
                ))}
              </div>

              <div style={box}>
                <div style={label}>{t("Labor")}</div>
                <div style={{ fontSize: 13 }}>{draft.labor.crew} × {draft.labor.days} {t("day")}{draft.labor.days === 1 ? "" : "s"} × {draft.labor.hoursPerDay} {t("hrs ×")} {money(q.laborRate)} = <strong>{money(preview.labor)}</strong></div>
                {draft.labor.basis && <div style={{ fontSize: 12, color: BRAND.sub, marginTop: 2 }}>{draft.labor.basis}</div>}
                <div style={Object.assign({}, label, { marginTop: 10 })}>{t("Materials at cost")}{isLaborOnly(q) ? t(" — labor-only quote: listed for the client, not in the price") : ""}</div>
                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", fontSize: 12.5, borderCollapse: "collapse" }}>
                    <tbody>
                      {draft.materials.map((m, i) => (
                        <tr key={i} style={{ borderBottom: `1px solid ${BRAND.line}` }}>
                          <td style={{ padding: "4px 4px 4px 0" }}>{m.desc}</td>
                          <td style={{ padding: 4, textAlign: "right", whiteSpace: "nowrap" }}>{m.qty} {m.unit}</td>
                          <td style={{ padding: 4, textAlign: "right", whiteSpace: "nowrap" }}>{money(m.unitCost)}</td>
                          <td style={{ padding: "4px 0 4px 4px", textAlign: "right", fontWeight: 600, whiteSpace: "nowrap" }}>{money(m.qty * m.unitCost)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div style={{ fontSize: 12, color: BRAND.sub, marginTop: 6 }}>{t("Materials")} {money(preview.materials)} {t("+ overhead")} {money(preview.overhead)} {t("+ your")} {q.marginPct}{t("% margin =")} <strong style={{ color: BRAND.navy }}>{money(preview.total)}</strong>
                </div>
              </div>

              {draft.measurements.length > 0 && (
                <div style={box}>
                  <div style={label}>{t("Sizes the price rests on")}</div>
                  {draft.measurements.map((m, i) => (
                    <div key={i} style={{ fontSize: 12.5, marginBottom: 3 }}>
                      {m.what}: <strong>{m.value}</strong> <span style={{ fontSize: 10.5, fontWeight: 700, color: SOURCE_COLOR[m.source] }}>· {m.source}</span>
                    </div>
                  ))}
                  {draft.measurements.some((m) => m.source !== "customer stated") && (
                    <div style={{ fontSize: 11.5, color: BRAND.amber, marginTop: 5, fontWeight: 600 }}>{t("Sizes not from the customer are estimates. Fine for a first reply — verify with a tape before this quote is approved.")}</div>
                  )}
                </div>
              )}

              {draft.questions.length > 0 && (
                <div style={box}>
                  <div style={label}>{t("Still need from the client")}</div>
                  <ol style={{ fontSize: 13, paddingLeft: 20, margin: 0 }}>{draft.questions.map((x, i) => <li key={i}>{x}</li>)}</ol>
                </div>
              )}

              {(draft.risks || draft.assumptions.length > 0) && (
                <div style={Object.assign({}, box, { background: "#FBF3DE", borderColor: "#EAD9A8" })}>
                  <div style={label}>{t("Internal — assumptions & risks")}</div>
                  {draft.assumptions.length > 0 && <ul style={{ fontSize: 12.5, paddingLeft: 18, margin: 0 }}>{draft.assumptions.map((x, i) => <li key={i} style={{ listStyle: "disc" }}>{x}</li>)}</ul>}
                  {draft.risks && <div style={{ fontSize: 12.5, marginTop: 6, color: BRAND.red, fontWeight: 600 }}>{draft.risks}</div>}
                </div>
              )}

              {draft.replyTemplate && (
                <div style={box}>
                  <div style={label}>{t("First reply to the customer (saved on the quote)")}</div>
                  <div style={{ fontSize: 13, whiteSpace: "pre-wrap", color: BRAND.ink }}>{renderReply(draft.replyTemplate, winTotal, draft.confidence, isLaborOnly(q), draft.market)}</div>
                </div>
              )}

              {err && <div style={{ color: BRAND.red, fontSize: 13, fontWeight: 600, marginBottom: 10 }}>{err}</div>}
              <div className="flex gap-2 flex-wrap">
                <Btn kind="gold" onClick={apply} disabled={!!busy}>{busy === "apply" ? t("Applying…") : t("Use this draft")}</Btn>
                <Btn kind="ghost" onClick={() => setDraft(null)} disabled={!!busy}>{t("Adjust photos / notes")}</Btn>
              </div>
              <div style={{ fontSize: 11.5, color: BRAND.sub, marginTop: 8 }}>{t("Applying fills the quote and opens the client-ready preview. Everything stays editable, and it still goes through approval.")}</div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ================= QUOTE FORM ================= */
function QuoteForm({ me, isOwner, isManager, settings, notify, existing, onSave, onAutosave: persistAutosave, onPreview, onCancel }) {
  const [q, setQ] = useState(() => { const initial = existing || {
    id: uid(),
    quoteNo: "Q-" + new Date().getFullYear() + "-" + Math.floor(1000 + Math.random() * 9000),
    createdBy: me.id, createdAt: new Date().toISOString(), status: "draft",
    clientName: "", clientPhone: "", clientEmail: "", clientAddress: "",
    category: CATEGORIES[0], jobTitle: "", description: "",
    lang: LANG, scopeItems: L10N(buildScope(CATEGORIES[0]), LANG), scopeSource: CATEGORIES[0], scopeEdited: false,
    exclusions: L10N(buildExclusions(), LANG),
    // No days yet: a blank quote shows $0 until the work is entered or drafted.
    crew: 2, days: 0, hoursPerDay: 8, laborRate: settings.laborRate,
    pricingMode: "labor",
    preparedBy: { id: me.id, name: me.name || "", email: me.email || "" },
    items: [], overheadPct: settings.overheadPct, marginPct: settings.targetMargin,
    discountPct: 0, notes: "", history: [{ at: new Date().toISOString(), by: me.name, action: "Created" }],
  }; const clean = Object.assign({}, initial); delete clean.__mobileBaseRevision; return clean; });
  const [dirty, setDirty] = useState(!!(IS_PLAY_APP && existing && Object.prototype.hasOwnProperty.call(existing, "__mobileBaseRevision")));
  const [saveState, setSaveState] = useState("");
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);
  const qRef = useRef(q); qRef.current = q;
  const baseRevision = useRef(existing && Object.prototype.hasOwnProperty.call(existing, "__mobileBaseRevision") ? existing.__mobileBaseRevision : nativeRevision(existing));
  const saveQueue = useRef(Promise.resolve());
  const onAutosave = (draft) => {
    if (!IS_PLAY_APP) return persistAutosave(draft).catch((e) => {
      setSaveState(t("Edits are not saved"));
      setSaveError((e && e.message) || "Could not save. Reconnect and retry.");
      notify(t("Couldn't save that — try again."));
    });
    const work = saveQueue.current.catch(() => {}).then(async () => {
      if (navigator.onLine === false) throw new Error("You're offline. Reconnect, then retry saving your edits.");
      const errors = nativeQuoteErrors(draft, settings, false).filter((x) => x !== "Enter the client's name.");
      if (errors.length) throw new Error(errors.join(" "));
      setSaveState(t("Saving to cloud…"));
      await persistAutosave(draft, { expectedRevision: baseRevision.current });
      baseRevision.current = nativeRevision(draft);
      if (nativeDraftContent(qRef.current) === nativeDraftContent(draft)) { nativeDraftRemove(me, q.id); setSaveState(t("Saved to cloud")); setSaveError(""); }
      else nativeDraftStore(me, qRef.current, baseRevision.current);
    }).catch((e) => {
      const kept = nativeDraftStore(me, qRef.current, baseRevision.current);
      setSaveState(kept ? t("Edits kept on this phone") : t("Edits are not saved"));
      setSaveError(e.message || "Could not save. Reconnect and retry.");
    });
    saveQueue.current = work;
    return work;
  };
  useEffect(() => {
    if (!IS_PLAY_APP || !dirty) return;
    const kept = nativeDraftStore(me, q, baseRevision.current);
    setSaveState(kept ? t("Edits kept on this phone") : t("Device storage is full. Keep this screen open until saved."));
  }, [q, dirty]);
  const [loggedStart, setLoggedStart] = useState(false);
  /* Autosave runs 1.2 s after typing stops. Submitting, approving, sending
     back or voiding stops it first, so an old draft can never land on top. */
  const autosaveTimer = useRef(null);
  const autosavePaused = useRef(false);
  const stopAutosave = () => { autosavePaused.current = true; if (autosaveTimer.current) { clearTimeout(autosaveTimer.current); autosaveTimer.current = null; } };
  const set = (k, v) => { autosavePaused.current = false; setDirty(true); setQ((p) => Object.assign({}, p, { [k]: v })); };
  const locked = isVoid(q) || (!isManager && ["approved", "sent", "negotiating", "won", "lost"].includes(q.status));
  useEffect(() => {
    if (!dirty) return;
    if (!existing && !loggedStart) { logActivity(me.name, "Started a new draft", q.quoteNo); setLoggedStart(true); }
    if (locked || autosavePaused.current) return; // approved/sent/won/lost quotes are read-only for associates
    const t = setTimeout(() => { autosaveTimer.current = null; if (!autosavePaused.current) onAutosave(Object.assign({}, q, { updatedAt: new Date().toISOString() })); }, 1200);
    autosaveTimer.current = t;
    return () => clearTimeout(t);
  }, [q, dirty]);
  const c = computeQuote(q, settings);
  const health = marginHealth(c.realMargin);

  const scopeItems = q.scopeItems || [];
  const exclusions = q.exclusions || [];
  const setScope = (arr, edited) => setQ((p) => Object.assign({}, p, { scopeItems: arr, scopeEdited: edited === undefined ? true : edited }));
  const toggleScope = (id) => { setDirty(true); setScope(scopeItems.map((s) => (s.id === id ? Object.assign({}, s, { on: !s.on }) : s))); };
  const editScope = (id, text) => { setDirty(true); setScope(scopeItems.map((s) => (s.id === id ? Object.assign({}, s, { text }) : s))); };
  const rmScope = (id) => { setDirty(true); setScope(scopeItems.filter((s) => s.id !== id)); };
  const addScope = () => { setDirty(true); setScope(scopeItems.concat([{ id: uid(), text: "", on: true }])); };
  const loadScope = () => { setDirty(true); setQ((p) => Object.assign({}, p, { scopeItems: L10N(buildScope(p.category, p), p.lang), scopeSource: p.category, scopeEdited: false })); };
  const toggleExcl = (id) => { setDirty(true); setQ((p) => Object.assign({}, p, { exclusions: exclusions.map((s) => (s.id === id ? Object.assign({}, s, { on: !s.on }) : s)) })); };

  const changeCategory = (cat) => {
    setDirty(true);
    setQ((p) => {
      const fresh = !p.scopeEdited || !(p.scopeItems || []).length;
      const next = Object.assign({}, p, { category: cat });
      if (cat === "Holiday Lighting") {
        next.holidayStories = p.holidayStories || "1";
        next.holidayCoverage = p.holidayCoverage || "all";
        Object.assign(next, HOLIDAY_LABOR[next.holidayStories + "-" + next.holidayCoverage]);
        if (!p.jobTitle) next.jobTitle = holidayTitle(next.holidayStories, next.holidayCoverage);
      }
      if (fresh) Object.assign(next, { scopeItems: L10N(buildScope(cat, next), next.lang), scopeSource: cat, scopeEdited: false });
      if (SERVICE_EXCLUSIONS[cat] || SERVICE_EXCLUSIONS[p.category]) next.exclusions = exclusionsFor(cat, p.exclusions);
      return next;
    });
  };

  /* Holiday Lighting: house height and how much of it gets lights. Each
     change rewrites the scope (unless it was hand-edited), the starting
     crew and hours, and an auto-filled job title. */
  const setHoliday = (k, v) => {
    setDirty(true);
    setQ((p) => {
      const next = Object.assign({}, p, { [k]: v });
      const st = next.holidayStories || "1", cov = next.holidayCoverage || "all";
      Object.assign(next, HOLIDAY_LABOR[st + "-" + cov]);
      if (!p.jobTitle || p.jobTitle === holidayTitle(p.holidayStories || "1", p.holidayCoverage || "all")) next.jobTitle = holidayTitle(st, cov);
      if (!p.scopeEdited) Object.assign(next, { scopeItems: L10N(buildScope("Holiday Lighting", next), next.lang), scopeSource: "Holiday Lighting", scopeEdited: false });
      return next;
    });
  };

  const addItem = () => set("items", q.items.concat([{ id: uid(), desc: "", qty: 1, price: 0 }]));  const setItem = (id, k, v) => set("items", q.items.map((it) => (it.id === id ? Object.assign({}, it, { [k]: v }) : it)));
  const rmItem = (id) => set("items", q.items.filter((it) => it.id !== id));

  /* "Labor + materials": the AI reads the scope, sizes, findings and photos
     and lists everything to buy. With items already listed, it adds only
     what's missing. */
  const [matBusy, setMatBusy] = useState(false);
  const [matNote, setMatNote] = useState("");
  const detectMaterials = async () => {
    if (!CLOUD || !fbAuth || !fbAuth.currentUser) return notify(t("Sign in again to list materials."));
    const scope = (q.scopeItems || []).filter((x) => x.on && String(x.text || "").trim()).map((x) => x.text);
    if (!q.jobTitle && !q.description && !scope.length) { setMatNote(t("Add a job title, description or scope first — or use the AI assistant — so there's something to list materials for.")); return; }
    setMatBusy(true); setMatNote("");
    try {
      const p = q.property;
      const propertyFacts = p ? [p.roof ? "roof about " + p.roof.sqft + " sq ft (" + p.roof.squares + " squares), pitch " + p.roof.pitch : "", p.roof && p.roof.footprintSqft ? "building footprint about " + p.roof.footprintSqft + " sq ft" : "", p.parcel && p.parcel.lotSqft ? "lot about " + p.parcel.lotSqft + " sq ft" : ""].filter(Boolean).join("; ") : "";
      const photos = (q.attachments || []).filter((a) => a.kind === "photo" && /^data:image\/(jpeg|png|webp|gif);base64,/.test(a.thumb || "")).slice(0, 6)
        .map((a) => { const m = /^data:(image\/[a-z]+);base64,(.+)$/.exec(a.thumb); return { mediaType: m[1], data: m[2] }; });
      const existing = (q.items || []).filter((it) => String(it.desc || "").trim()).map((it) => it.desc + (it.qty ? " — " + it.qty + " " + (it.unit || "") : ""));
      const body = {
        idToken: await fbAuth.currentUser.getIdToken(), existing, images: photos,
        quote: {
          category: q.category, jobTitle: q.jobTitle, description: q.description,
          clientAddress: q.clientAddress, city: p && p.address ? p.address : "",
          scope, findings: (q.assessment || []).filter((a) => a.on !== false && a.title).map((a) => a.title + (a.detail ? " — " + a.detail : "")),
          measurements: ((q.aiDraft && q.aiDraft.measurements) || []).map((m) => m.what + ": " + m.value + " (" + m.source + ")"),
          crewPlan: q.crew + " people × " + q.days + " days", propertyFacts, notes: q.notes,
        },
      };
      const r = await fetch("/api/materials", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || "Couldn't list the materials. Try again.");
      const found = (data.items || []).map((m) => ({ id: uid(), desc: m.desc, qty: m.qty, unit: m.unit, price: m.unitCost, ai: true, why: m.why || "" }));
      setDirty(true);
      setQ((prev) => Object.assign({}, prev, { items: (prev.items || []).filter((it) => String(it.desc || "").trim()).concat(found) }));
      setMatNote(found.length
        ? (existing.length ? t("Added ") + found.length + t(" missing item") + (found.length === 1 ? "" : "s") + "." : t("Listed ") + found.length + t(" items.")) + (data.basis ? " " + data.basis : "") + t(" Check quantities and prices before sending.")
        : t("Nothing missing — the list already covers this scope."));
      logActivity(me.name, "Listed materials with AI (" + found.length + " items)", q.quoteNo);
    } catch (e) { setMatNote(e.message || t("Couldn't list the materials.")); }
    setMatBusy(false);
  };
  const changePricing = (mode) => {
    set("pricingMode", mode);
    if (mode === "turnkey" && !locked) detectMaterials();
  };

  const commitQuote = async (next, opts) => {
    if (!IS_PLAY_APP) return onSave(next, opts);
    setSaving(true); setSaveError("");
    try {
      await saveQueue.current;
      if (navigator.onLine === false) throw new Error("You're offline. Reconnect and retry saving.");
      await onSave(next, Object.assign({}, opts, { expectedRevision: baseRevision.current }));
      nativeDraftRemove(me, q.id);
      return true;
    } catch (e) {
      const kept = nativeDraftStore(me, q, baseRevision.current);
      setSaveError(e.message || "Could not save. Reconnect and retry.");
      setSaveState(kept ? t("Edits kept on this phone") : t("Edits are not saved. Keep this screen open."));
      return false;
    } finally { setSaving(false); }
  };

  const save = async (submit, opts) => {
    if (IS_PLAY_APP) {
      const errors = nativeQuoteErrors(q, settings, submit);
      if (errors.length) { setSaveError(errors.join(" ")); document.getElementById("siq-save-status")?.focus(); return; }
    } else if (!q.clientName.trim()) return alert(t("Enter the client's name."));
    stopAutosave();
    if (submit && !(Number(q.days) > 0) && !(q.items || []).length) return alert(t("Add the days on site (or materials) before submitting — the quote is still $0."));
    const next = Object.assign({}, q, { updatedAt: new Date().toISOString() });
    if (submit) {
      next.status = isManager ? "approved" : "pending";
      next.history = (q.history || []).concat([{ at: new Date().toISOString(), by: me.name, action: isManager ? "Saved & approved" : "Submitted for review" }]);
      logActivity(me.name, isManager ? "Saved & approved quote" : "Submitted quote for review", q.quoteNo);
    } else {
      next.history = (q.history || []).concat([{ at: new Date().toISOString(), by: me.name, action: "Saved draft" }]);
      logActivity(me.name, "Saved draft", q.quoteNo);
    }
    await commitQuote(next, opts);
    // Who gets told (and how) is decided in upsertQuote, for every save path.
  };

  /* A manager looking at someone else's submitted work can bounce it back
     with a note, or void it, right here — no need to leave the editor. */
  const canReview = isManager && existing && q.createdBy !== me.id
    && ["pending", "changes", "draft"].includes(q.status);

  const sendBack = async () => {
    stopAutosave();
    const note = window.prompt("What should they change?\n(e.g. Margin too thin — raise to 22%)", q.reviewNote || "");
    if (note === null) { autosavePaused.current = false; return; }
    await commitQuote(Object.assign({}, q, {
      status: "changes",
      reviewNote: note.trim(),
      updatedAt: new Date().toISOString(),
      history: (q.history || []).concat([{ at: new Date().toISOString(), by: me.name, action: "Requested changes" + (note.trim() ? " — " + note.trim() : "") }]),
    }));
    logActivity(me.name, "Requested changes on quote", q.quoteNo);
  };

  const voidThis = async () => {
    stopAutosave();
    if (!window.confirm("Void quote " + q.quoteNo + "?\n\nVoiding is permanent. The quote is frozen for good — it can't be edited, printed, or brought back, and it stops counting toward any total.")) { autosavePaused.current = false; return; }
    const reason = window.prompt("Why is this quote being voided?\n(e.g. duplicate, client cancelled, priced in error)");
    if (reason === null) return;
    await commitQuote(Object.assign({}, q, {
      status: "void", voidReason: reason.trim(), voidedAt: new Date().toISOString(),
      voidedBy: me.name, prevStatus: q.status,
      history: (q.history || []).concat([{ at: new Date().toISOString(), by: me.name, action: "Voided" + (reason.trim() ? " — " + reason.trim() : "") }]),
    }));
    logActivity(me.name, "Voided quote", q.quoteNo);
  };

  const Stepper = ({ label, value, min, onChange, unit }) => (
    <div>
      <div style={{ fontSize: 12, textTransform: "uppercase", letterSpacing: "0.08em", color: BRAND.sub, fontWeight: 700, marginBottom: 6, fontFamily: "'Barlow Condensed', sans-serif" }}>{label}</div>
      <div className="flex items-center gap-2">
        <button aria-label={"Decrease " + label.toLowerCase()} onClick={() => onChange(Math.max(min, value - 1))} disabled={locked} style={{ width: 36, height: 36, borderRadius: 8, border: `1.5px solid ${BRAND.line}`, background: "#fff", fontSize: 18, cursor: "pointer", color: BRAND.navy }}>−</button>
        <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: 26, fontWeight: 700, color: BRAND.navy, minWidth: 44, textAlign: "center" }}>{value}<span style={{ fontSize: 13, color: BRAND.sub, fontWeight: 500 }}> {unit}</span></div>
        <button aria-label={"Increase " + label.toLowerCase()} onClick={() => onChange(value + 1)} disabled={locked} style={{ width: 36, height: 36, borderRadius: 8, border: `1.5px solid ${BRAND.gold}`, background: BRAND.gold, fontSize: 18, cursor: "pointer", color: BRAND.navy, fontWeight: 700 }}>+</button>
      </div>
    </div>
  );

  const h3Style = { fontFamily: "'Barlow Condensed', sans-serif", fontSize: 20, fontWeight: 700, color: BRAND.navy, marginBottom: 14, letterSpacing: "0.04em" };

  /* Fills the form from a read lead. By default it only touches fields that
     are still empty, so a half-typed quote never gets clobbered. Scope lines
     it suggests are added switched off — somebody has to agree to each one
     before it reaches the client. */
  const applyLead = (f, overwrite, shots) => {
    if (shots && shots.length) attachShots(shots, "lead");
    setDirty(true);
    setQ((p) => {
      const take = (key, val) => (val && (overwrite || !String(p[key] || "").trim()) ? val : p[key]);
      const next = Object.assign({}, p, {
        clientName: take("clientName", f.clientName),
        clientPhone: take("clientPhone", f.clientPhone),
        clientEmail: take("clientEmail", f.clientEmail),
        clientAddress: take("clientAddress", f.clientAddress),
        jobTitle: take("jobTitle", f.jobTitle),
        description: take("description", f.description),
      });
      // Changing the category swaps in that trade's scope template.
      if (f.category && (overwrite || p.category === CATEGORIES[0]) && f.category !== p.category) {
        next.category = f.category;
        if (!p.scopeEdited) { next.scopeItems = L10N(buildScope(f.category), next.lang); next.scopeSource = f.category; }
      }
      const suggestions = (f.scopeSuggestions || []).map((t) => ({ id: uid(), text: t, on: false, fromLead: true }));
      if (suggestions.length) next.scopeItems = (next.scopeItems || []).concat(suggestions);
      // What the customer said about size, timing and budget belongs in the
      // estimator's notes — never in the pricing.
      const extra = [
        f.measurements && f.measurements.length ? "Customer stated: " + f.measurements.join("; ") : "",
        f.timeline ? "Timeline: " + f.timeline : "",
        f.budgetMentioned ? "Budget named: " + f.budgetMentioned : "",
        f.sourcePlatform ? "Lead source: " + f.sourcePlatform : "",
      ].filter(Boolean).join("\n");
      if (extra) next.notes = (p.notes ? p.notes.trim() + "\n\n" : "") + extra;
      next.leadReadAt = new Date().toISOString();
      return next;
    });
    notify(t("Form filled from the lead — check every field before submitting."));
  };

  /* Photos and lead screenshots live with the quote — the record of what the
     site looked like and what the customer asked for.

     Each photo is attached straight away as a small copy inside the quote, so
     nothing waits on the network. The full-size original then uploads to
     Firebase Storage in the background; if Storage isn't set up, or the upload
     fails, the quote simply keeps the small copy. */
  const attachFrom = (shots, kind, showSet) => shots.map((sh, i) => ({
    id: uid(), thumb: sh.thumb || "", url: "", path: "", kind: kind || "photo",
    show: !!(showSet && showSet.has(i + 1)), at: new Date().toISOString(), by: me.name,
  }));

  const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error("timed out")), ms))]);

  const uploadInBackground = (shots, atts) => {
    if (!fbStorage || storageMissing) return;
    shots.forEach(async (sh, i) => {
      const att = atts[i];
      try {
        const path = `leads/${me.id}/${q.id}/${Date.now()}-${i}.jpg`;
        const ref = fbStorage.ref().child(path);
        const put = () => withTimeout(ref.put(dataUrlToBlob(sh.dataUrl), { contentType: "image/jpeg" }), 90000);
        // One more try after a short pause — weak signal usually comes back.
        try { await put(); } catch (e1) { await new Promise((r) => setTimeout(r, 8000)); await put(); }
        const url = await withTimeout(ref.getDownloadURL(), 20000);
        setDirty(true);
        setQ((p) => Object.assign({}, p, {
          attachments: (p.attachments || []).map((a) => (a.id === att.id ? Object.assign({}, a, { url, path }) : a)),
        }));
      } catch (e) {
        // No Storage bucket on the project (Firebase answers 404). That is a setup
        // choice, not a fault: the quote keeps the small copy, so stop trying for the
        // rest of this session and don't raise an alert for it.
        if (isStorageMissing(e)) { storageMissing = true; console.warn("[S-I-Quotespro] Firebase Storage is not set up; keeping the small photo copy."); return; }
        warn("full-size photo upload (the small copy is kept)")(e);
      }
    });
  };

  const attachShots = (shots, kind) => {
    const atts = attachFrom(shots, kind);
    setDirty(true);
    setQ((p) => Object.assign({}, p, { attachments: (p.attachments || []).concat(atts) }));
    uploadInBackground(shots, atts);
  };

  /* Applies an AI draft to the quote, then opens the client-ready preview.
     Client fields only fill blanks; the work — scope, crew, materials,
     assessment, exclusions — comes from the draft. */
  /* Starting an AI draft: the photos go onto the quote and the quote is saved
     straight away, so the job and its photos survive the phone locking. */
  const startJob = (shots) => {
    if (!shots || !shots.length) { if (!locked) onAutosave(Object.assign({}, q, { updatedAt: new Date().toISOString() })); return []; }
    // A retry sends the same photos again: reuse the copies already on the quote.
    const have = new Map((q.attachments || []).filter((a) => a && a.thumb).map((a) => [a.thumb, a.id]));
    const fresh = shots.filter((sh) => !sh.thumb || !have.has(sh.thumb));
    const atts = attachFrom(fresh, "photo");
    const next = Object.assign({}, q, { attachments: (q.attachments || []).concat(atts), updatedAt: new Date().toISOString() });
    setDirty(true); setQ(next);
    if (!locked) onAutosave(next);
    uploadInBackground(fresh, atts);
    return shots.map((sh) => (sh.thumb && have.has(sh.thumb) ? have.get(sh.thumb) : atts[fresh.indexOf(sh)].id));
  };

  const applyDraft = (d, shots, existingIds) => {
    const referenced = new Set(d.findings.map((f) => f.photo).filter((n) => n > 0));
    const reuse = existingIds && existingIds.length ? existingIds : null;
    const atts = reuse
      ? reuse.map((id) => (q.attachments || []).find((a) => a.id === id)).filter(Boolean)
      : attachFrom(shots || [], "photo", referenced);
    const blank = (k) => !String(q[k] || "").trim();
    const off = new Set(d.exclusionsOff || []);
    const next = Object.assign({}, q, {
      clientName: blank("clientName") && d.clientName ? d.clientName : q.clientName,
      clientPhone: blank("clientPhone") && d.clientPhone ? d.clientPhone : q.clientPhone,
      clientEmail: blank("clientEmail") && d.clientEmail ? d.clientEmail : q.clientEmail,
      clientAddress: blank("clientAddress") && d.clientAddress ? d.clientAddress : q.clientAddress,
      category: d.category, jobTitle: d.jobTitle || q.jobTitle,
      description: d.projectSummary || q.description,
      scopeItems: d.scope.map((x) => (typeof x === "string"
        ? { id: uid(), text: x, on: true, ai: true, standard: 0 }
        : { id: uid(), text: x.text, on: x.on !== false, ai: true, standard: x.standard || 0 })),
      scopeSource: d.category, scopeEdited: true,
      exclusions: STANDARD_EXCLUSIONS.map((t, i) => ({ id: uid(), text: t, on: !off.has(i + 1) })),
      crew: d.labor.crew, days: d.labor.days, hoursPerDay: d.labor.hoursPerDay,
      items: d.materials.map((m) => ({ id: uid(), desc: m.desc, qty: m.qty, unit: m.unit, price: m.unitCost, ai: true })),
      assessment: d.findings.map((f) => ({
        id: uid(), title: f.title, detail: f.detail, priority: f.priority, photo: f.photo,
        attId: f.photo > 0 && atts[f.photo - 1] ? atts[f.photo - 1].id : "", photoUrl: "", on: true,
      })),
      attachments: reuse
        ? (q.attachments || []).map((a) => (reuse.includes(a.id) ? Object.assign({}, a, { show: referenced.has(reuse.indexOf(a.id) + 1) }) : a))
        : (q.attachments || []).concat(atts),
      aiDraft: {
        at: new Date().toISOString(), by: me.name, model: d.model, confidence: d.confidence, confidenceReason: d.confidenceReason,
        needsSiteVisit: d.needsSiteVisit, measurements: d.measurements, assumptions: d.assumptions,
        questions: d.questions, risks: d.risks, laborBasis: d.labor.basis, photoCount: d.photoCount,
        timeline: d.timeline || "", budgetMentioned: d.budgetMentioned || "",
        market: d.market || null,
      },
      replyTemplate: d.replyTemplate || q.replyTemplate || "",
      aiDrafted: true,
      updatedAt: new Date().toISOString(),
      history: (q.history || []).concat([{ at: new Date().toISOString(), by: me.name, action: "Applied AI draft (" + d.confidence + " confidence, " + (d.photoCount || 0) + " photos)" }]),
    });
    // Price to win: just under the local market, never below the minimum margin.
    const win = priceToWin(next, settings, d.market);
    if (win) { next.marginPct = win.marginPct; next.discountPct = 0; next.aiDraft.pricingNote = win.note; }
    setDirty(true);
    setQ(next);
    // Save it right away rather than waiting for the autosave tick.
    if (!locked) onAutosave(next);
    if (!reuse) uploadInBackground(shots || [], atts);
    try { window.scrollTo({ top: 0, behavior: "smooth" }); } catch {}
    notify(t("AI draft applied — here's the client-ready quote."));
    setTimeout(() => onPreview(next), 250);
  };

  const assessment = q.assessment || [];
  const setAssess = (id, patch) => { setDirty(true); setQ((p) => Object.assign({}, p, { assessment: (p.assessment || []).map((a) => (a.id === id ? Object.assign({}, a, patch) : a)) })); };
  const rmAssess = (id) => { setDirty(true); setQ((p) => Object.assign({}, p, { assessment: (p.assessment || []).filter((a) => a.id !== id) })); };
  const addAssess = () => { setDirty(true); setQ((p) => Object.assign({}, p, { assessment: (p.assessment || []).concat([{ id: uid(), title: "", detail: "", priority: "recommended", photo: 0, photoUrl: "", on: true }]) })); };
  const togglePhoto = (i) => { setDirty(true); setQ((p) => Object.assign({}, p, { attachments: (p.attachments || []).map((a, j) => (j === i ? Object.assign({}, a, { show: !a.show }) : a)) })); };

  /* The reply carries a price range, so for an associate it unlocks with
     approval — same rule as printing the quote. */
  const releasable = ["approved", "sent", "negotiating", "won"].includes(q.status);
  const canSendReply = !isVoid(q) && (isManager || releasable);
  const replyText = renderReply(q.replyTemplate, c.total, (q.aiDraft && q.aiDraft.confidence) || "medium", isLaborOnly(q), q.aiDraft && q.aiDraft.market);
  const copyReply = async () => {
    try { await navigator.clipboard.writeText(replyText); notify(t("Reply copied — paste it into Thumbtack.")); }
    catch { window.prompt("Copy the reply:", replyText); }
    logActivity(me.name, "Copied the client reply", q.quoteNo);
  };
  const phoneDigits = String(q.clientPhone || "").replace(/[^0-9+]/g, "");
  const startReply = () => {
    setDirty(true);
    const first = (q.clientName || "").split(" ")[0];
    set("replyTemplate", "Hey" + (first ? " " + first : " there") + "! " + (COMPANY.signer ? COMPANY.signer + " with " : "") + COMPANY.name + " — happy to help with your " + (q.jobTitle || "project").toLowerCase() + ".\n\n"
      + "Based on what you sent, jobs like this start at just {{PRICE_FROM}}. Most contractors around here charge {{MARKET_RANGE}}.\n"
      + "Licensed & insured, written itemized quote, 90-day workmanship warranty. I'd lock in the exact price after a quick look — could go up a bit depending on what we find.\n\n"
      + "When's a good time for me to swing by?\n— " + (COMPANY.signer || COMPANY.name));
  };


  const attachments = q.attachments || [];

  return (
    <div className="grid md-grid-cols-3 gap-5">
      {IS_PLAY_APP && <div id="siq-save-status" tabIndex={-1} role={saveError ? "alert" : "status"} className="siq-save-status md-col-span-3" style={{ gridColumn: "1 / -1", padding: 12, background: saveError ? "#F9E5E3" : "#fff", borderRadius: 8 }}>
        <strong>{saving ? t("Saving…") : saveState || t("New edits will be backed up on this phone")}</strong>
        {saveError && <p style={{ marginTop: 5 }}>{saveError}</p>}
        {!locked && saveError && <Btn small kind="ghost" disabled={saving} onClick={() => onAutosave(Object.assign({}, q, { updatedAt: new Date().toISOString() }))}>{t("Retry cloud save")}</Btn>}
      </div>}
      <div className="md-col-span-2 flex flex-col gap-5">
        <Card>
          <h3 style={h3Style}>{t("1 · CLIENT")}</h3>
          <AiAssistant me={me} q={q} settings={settings} disabled={locked} onApplyDraft={applyDraft} onApplyLead={applyLead} onStartJob={startJob} onProperty={(p) => set("property", p)} notify={notify} />
          {attachments.length > 0 && (
            <div style={{ marginBottom: 14 }}>
              <div style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: "0.06em", color: BRAND.sub, fontWeight: 700, marginBottom: 6 }}>{t("Photos & screenshots on file (")}{attachments.length})</div>
              <div className="flex gap-2 flex-wrap">
                {attachments.map((a, i) => (
                  <div key={i} style={{ textAlign: "center" }}>
                    <a href={a.url || undefined} target="_blank" rel="noopener noreferrer" title={"Added by " + (a.by || "unknown") + " · " + fmtDate(a.at) + (a.url ? "" : " · small copy only")}>
                      <img src={attSrc(a)} alt="" style={{ width: 64, height: 64, objectFit: "cover", borderRadius: 6, border: `2px solid ${a.show ? BRAND.gold : BRAND.line}` }} />
                    </a>
                    {!locked && (
                      <label style={{ display: "block", fontSize: 10.5, color: a.show ? BRAND.navy : BRAND.sub, fontWeight: 700, cursor: "pointer", marginTop: 2 }}>
                        <input type="checkbox" checked={!!a.show} onChange={() => togglePhoto(i)} style={{ marginRight: 3, verticalAlign: "middle" }} />{t("On quote")}</label>
                    )}
                  </div>
                ))}
              </div>
              <div style={{ fontSize: 11.5, color: BRAND.sub, marginTop: 4 }}>{t("Ticked photos print on the client's quote as a photo reference. Screenshots of the lead stay internal.")}</div>
            </div>
          )}
          <div className="grid md-grid-cols-2 gap-x-4">
            <Field label={t("Client name")}><input style={inputStyle} disabled={locked} value={q.clientName} onChange={(e) => set("clientName", e.target.value)} placeholder={t("Full name")} /></Field>
            <Field label={t("Phone")}><input type="tel" autoComplete="tel" style={inputStyle} disabled={locked} value={q.clientPhone} onChange={(e) => set("clientPhone", e.target.value)} placeholder="(832) 000-0000" /></Field>
            <Field label={t("Email")}><input style={inputStyle} disabled={locked} value={q.clientEmail} onChange={(e) => set("clientEmail", e.target.value)} placeholder={t("client@email.com")} /></Field>
            <Field label={t("Job address")}><input style={inputStyle} disabled={locked} value={q.clientAddress} onChange={(e) => set("clientAddress", e.target.value)} placeholder={t("Street, City, TX")} /></Field>
          </div>
          <PropertyPanel q={q} locked={locked} onProperty={(p) => set("property", p)} />
        </Card>

        <Card>
          <h3 style={h3Style}>{t("2 · THE WORK")}</h3>
          <div className="grid md-grid-cols-2 gap-x-4">
            <Field label={t("Category")}>
              <select style={inputStyle} disabled={locked} value={q.category} onChange={(e) => changeCategory(e.target.value)}>
                {CATEGORIES.map((x) => <option key={x} value={x}>{t(x)}</option>)}
              </select>
            </Field>
            <Field label={t("Client document language")}><select style={inputStyle} disabled={locked} value={q.lang || "en"} onChange={(e) => { const L = e.target.value; setDirty(true); setQ((p) => Object.assign({}, p, { lang: L, scopeItems: L10N(p.scopeItems, L), exclusions: L10N(p.exclusions, L) })); }}><option value="en">English</option><option value="es">Español</option></select></Field>
            <Field label={t("Job title")}><input style={inputStyle} disabled={locked} value={q.jobTitle} onChange={(e) => set("jobTitle", e.target.value)} placeholder={t("e.g. Master bath tile & vanity replacement")} /></Field>
          </div>
          {q.category === "Holiday Lighting" && (
            <div className="grid md-grid-cols-2 gap-x-4">
              <div className="mb-4"><span className="block text-xs mb-1" style={{ color: BRAND.sub, fontFamily: "'Barlow Condensed', sans-serif", letterSpacing: "0.08em", fontWeight: 600, textTransform: "uppercase" }}>{t("House height")}</span>
                <div className="flex gap-2">
                  {Object.keys(HOLIDAY_STORIES).map((k) => (
                    <button key={k} type="button" disabled={locked} onClick={() => setHoliday("holidayStories", k)}
                      style={{ flex: 1, padding: "10px 8px", borderRadius: 8, fontSize: 14, fontWeight: 700, cursor: locked ? "default" : "pointer",
                        border: `1.5px solid ${(q.holidayStories || "1") === k ? BRAND.gold : BRAND.line}`,
                        background: (q.holidayStories || "1") === k ? BRAND.gold : "#fff", color: BRAND.navy }}>
                      {k === "1" ? t("1 story") : t("2 stories")}
                    </button>
                  ))}
                </div>
              </div>
              <div className="mb-4"><span className="block text-xs mb-1" style={{ color: BRAND.sub, fontFamily: "'Barlow Condensed', sans-serif", letterSpacing: "0.08em", fontWeight: 600, textTransform: "uppercase" }}>{t("Where the lights go")}</span>
                <div className="flex gap-2">
                  {Object.keys(HOLIDAY_COVERAGE).map((k) => (
                    <button key={k} type="button" disabled={locked} onClick={() => setHoliday("holidayCoverage", k)}
                      style={{ flex: 1, padding: "10px 8px", borderRadius: 8, fontSize: 14, fontWeight: 700, cursor: locked ? "default" : "pointer",
                        border: `1.5px solid ${(q.holidayCoverage || "all") === k ? BRAND.gold : BRAND.line}`,
                        background: (q.holidayCoverage || "all") === k ? BRAND.gold : "#fff", color: BRAND.navy }}>
                      {k === "front" ? t("Front only") : t("All around")}
                    </button>
                  ))}
                </div>
              </div>
              <div style={{ fontSize: 12, color: BRAND.sub, marginTop: -8, marginBottom: 12, gridColumn: "1 / -1" }}>{t("These set the scope and a starting crew and hours — adjust under Labor. Add the lights, clips and timer as materials.")}</div>
            </div>
          )}
          <Field label={t("Extra detail for the client (optional)")} hint={t("Sizes, colors, brands, or anything specific to this job. Appears above the scope list.")}>
            <textarea style={Object.assign({}, inputStyle, { minHeight: 70 })} disabled={locked} value={q.description} onChange={(e) => set("description", e.target.value)} placeholder={t("Approx. 120 sq ft of porcelain tile in master bath; client selecting 12x24 in matte finish…")} />
          </Field>
        </Card>

        {(assessment.length > 0 || q.aiDrafted) && (
          <Card>
            <div className="flex items-center justify-between flex-wrap gap-2 mb-2">
              <h3 style={Object.assign({}, h3Style, { marginBottom: 0 })}>{t("SITE ASSESSMENT")}</h3>
              {!locked && <Btn small kind="ghost" onClick={addAssess}>{t("+ Add finding")}</Btn>}
            </div>
            <div style={{ fontSize: 13, color: BRAND.sub, marginBottom: 12 }}>{t("What was found on site. Ticked findings print on the quote above the scope, so the client sees why each piece of work is needed.")}</div>
            {assessment.map((a) => (
              <div key={a.id} className="flex gap-2 mb-3 items-start">
                <input type="checkbox" disabled={locked} checked={a.on} onChange={() => setAssess(a.id, { on: !a.on })} style={{ width: 18, height: 18, flexShrink: 0, marginTop: 10, cursor: "pointer" }} />
                {findingPhoto(a, q) ? <img src={findingPhoto(a, q)} alt="" style={{ width: 52, height: 52, objectFit: "cover", borderRadius: 6, flexShrink: 0 }} /> : null}
                <div style={{ flex: 1, opacity: a.on ? 1 : 0.45 }}>
                  <div className="flex gap-2 mb-1">
                    <input style={Object.assign({}, inputStyle, { flex: 1, padding: "7px 10px", fontSize: 14, fontWeight: 600 })} disabled={locked} value={a.title} onChange={(e) => setAssess(a.id, { title: e.target.value })} placeholder={t("What was found")} />
                    <select style={Object.assign({}, inputStyle, { width: 128, padding: "7px 6px", fontSize: 13 })} disabled={locked} value={a.priority} onChange={(e) => setAssess(a.id, { priority: e.target.value })}>
                      {Object.keys(PRIORITY).map((k) => <option key={k} value={k}>{PRIORITY[k].label}</option>)}
                    </select>
                  </div>
                  <textarea style={Object.assign({}, inputStyle, { minHeight: 44, padding: "7px 10px", fontSize: 13 })} disabled={locked} value={a.detail} onChange={(e) => setAssess(a.id, { detail: e.target.value })} placeholder={t("Why it matters")} />
                </div>
                {!locked && <button onClick={() => rmAssess(a.id)} style={{ background: "none", border: "none", color: BRAND.red, cursor: "pointer", fontSize: 18, flexShrink: 0 }}>×</button>}
              </div>
            ))}
          </Card>
        )}

        <Card>
          <div className="flex items-center justify-between flex-wrap gap-2 mb-2">
            <h3 style={Object.assign({}, h3Style, { marginBottom: 0 })}>{t("3 · SCOPE OF WORK")}</h3>
            {!locked && (
              <div className="flex gap-2">
                <Btn small kind="ghost" onClick={loadScope}>{t("Reload standard scope")}</Btn>
                <Btn small kind="ghost" onClick={addScope}>{t("+ Add step")}</Btn>
              </div>
            )}
          </div>
          <div style={{ fontSize: 13, color: BRAND.sub, marginBottom: 12 }}>
            {q.aiDrafted ? t("Scope drafted for this job.") : (LANG === "es" ? "Alcance estándar de " + t(q.category) + " cargado." : "Standard " + q.category + " scope loaded.")} {t("Untick anything the client doesn't need, edit the wording, or add your own steps. Only ticked items print on the quote.")}</div>
          {scopeItems.map((s) => (
            <div key={s.id} className="flex items-center gap-2 mb-2">
              <input type="checkbox" disabled={locked} checked={s.on} onChange={() => toggleScope(s.id)} style={{ width: 18, height: 18, flexShrink: 0, cursor: "pointer" }} />
              <input
                style={Object.assign({}, inputStyle, { flex: 1, opacity: s.on ? 1 : 0.45, textDecoration: s.on ? "none" : "line-through", padding: "8px 10px", fontSize: 14 })}
                disabled={locked} value={s.text} onChange={(e) => editScope(s.id, e.target.value)} placeholder={t("Describe this step…")} />
              {!locked && <button onClick={() => rmScope(s.id)} style={{ background: "none", border: "none", color: BRAND.red, cursor: "pointer", fontSize: 18, flexShrink: 0 }}>×</button>}
            </div>
          ))}
          <div style={{ fontSize: 12, color: BRAND.sub, marginTop: 6 }}>
            {scopeItems.filter((s) => s.on).length} {t("of")} {scopeItems.length} {t("steps will appear on the client's quote.")}</div>
        </Card>

        <Card>
          <h3 style={h3Style}>{t("4 · NOT INCLUDED")}</h3>
          <div style={{ fontSize: 13, color: BRAND.sub, marginBottom: 12 }}>{t("These print on the quote to protect you from scope creep. Untick any that don't apply to this job.")}</div>
          {exclusions.map((s) => (
            <label key={s.id} className="flex items-center gap-2 mb-2" style={{ cursor: locked ? "default" : "pointer" }}>
              <input type="checkbox" disabled={locked} checked={s.on} onChange={() => toggleExcl(s.id)} style={{ width: 18, height: 18, flexShrink: 0 }} />
              <span style={{ fontSize: 14, opacity: s.on ? 1 : 0.45, textDecoration: s.on ? "none" : "line-through" }}>{s.text}</span>
            </label>
          ))}
        </Card>

        <Card>
          <h3 style={h3Style}>{t("5 · CREW & LABOR")}</h3>
          <div className="grid grid-cols-2 md-grid-cols-3 gap-4 mb-4">
            <Stepper label={t("Crew members")} value={q.crew} min={1} unit={t(q.crew === 1 ? "person" : "people")} onChange={(v) => set("crew", v)} />
            <Stepper label={t("Days on site")} value={q.days} min={0} unit={t(q.days === 1 ? "day" : "days")} onChange={(v) => set("days", v)} />
            <Stepper label={t("Hours per day")} value={q.hoursPerDay} min={1} unit={t("hrs")} onChange={(v) => set("hoursPerDay", v)} />
          </div>
          <div className="grid md-grid-cols-2 gap-x-4 items-end">
            <Field label={t("Labor rate ($/hr per person)")}><input style={inputStyle} disabled={locked} type="number" value={q.laborRate} onChange={(e) => set("laborRate", Number(e.target.value))} /></Field>
            <div style={{ background: BRAND.paper, borderRadius: 8, padding: "10px 14px", marginBottom: 16, fontSize: 14 }}>{t("Labor:")} {q.crew} × {q.days} × {q.hoursPerDay} {t("hrs ×")} {money(q.laborRate)} = <strong style={{ color: BRAND.navy }}>{money(c.labor)}</strong>
            </div>
          </div>
        </Card>

        <Card>
          <div className="flex items-center justify-between mb-3">
            <h3 style={Object.assign({}, h3Style, { marginBottom: 0 })}>{t("6 · MATERIALS & EXTRAS")}</h3>
            {!locked && <Btn small kind="ghost" onClick={addItem}>{t("+ Add item")}</Btn>}
          </div>
          <Field label={t("What this quote covers")}>
            <select style={inputStyle} disabled={locked || matBusy} value={isLaborOnly(q) ? "labor" : "turnkey"} onChange={(e) => changePricing(e.target.value)}>
              <option value="labor">{t("Labor only — client supplies materials")}</option>
              <option value="turnkey">{t("Labor + materials")}</option>
            </select>
          </Field>
          {!locked && CLOUD && (
            <div className="flex items-center gap-2 flex-wrap" style={{ marginTop: -6, marginBottom: 10 }}>
              <Btn small kind="ghost" disabled={matBusy} onClick={detectMaterials}>{matBusy ? t("Listing materials for this job…") : (q.items.length ? t("🔍 Find missing materials") : t("🔍 List materials with AI"))}</Btn>
              {matBusy && <span style={{ fontSize: 12, color: BRAND.sub }}>{t("Reading the scope, sizes and photos — about 20–40 seconds.")}</span>}
            </div>
          )}
          {matNote && <div style={{ background: "#F4F7FB", border: `1px solid ${BRAND.line}`, borderRadius: 8, padding: "8px 12px", fontSize: 12.5, color: BRAND.ink, marginBottom: 10 }}>{matNote}</div>}
          {isLaborOnly(q) && q.items.length > 0 && (
            <div style={{ background: BRAND.paper, borderRadius: 8, padding: "8px 12px", fontSize: 12.5, color: BRAND.sub, marginBottom: 10 }}>{t("Labor only: these materials are")} <strong>{t("not in the price")}</strong>{t(". They print on the quote as a shopping list for the client. Switch to \"Labor + materials\" to include them.")}</div>
          )}
          {q.items.length === 0 && <div style={{ fontSize: 13, color: BRAND.sub }}>{isLaborOnly(q) ? t("No materials listed. Add items if you'd like to give the client a shopping list.") : t("No materials yet.")}</div>}
          {q.items.map((it) => (
            <div key={it.id} className="flex gap-2 mb-2 items-center flex-wrap">
              <input style={Object.assign({}, inputStyle, { flex: "2 1 180px" })} disabled={locked} title={it.why || ""} placeholder={t("Item — e.g. Porcelain tile 12x24")} value={it.desc} onChange={(e) => setItem(it.id, "desc", e.target.value)} />
              <input style={Object.assign({}, inputStyle, { flex: "0 1 70px" })} disabled={locked} type="number" placeholder={t("Qty")} value={it.qty} onChange={(e) => setItem(it.id, "qty", e.target.value)} />
              <input style={Object.assign({}, inputStyle, { flex: "0 1 64px" })} disabled={locked} placeholder={t("unit")} value={it.unit || ""} onChange={(e) => setItem(it.id, "unit", e.target.value)} />
              <input style={Object.assign({}, inputStyle, { flex: "0 1 110px" })} disabled={locked} type="number" placeholder={t("Unit $")} value={it.price} onChange={(e) => setItem(it.id, "price", e.target.value)} />
              <div style={{ width: 90, textAlign: "right", fontWeight: 600, fontSize: 14 }}>{money((Number(it.qty) || 0) * (Number(it.price) || 0))}</div>
              {!locked && <button onClick={() => rmItem(it.id)} style={{ background: "none", border: "none", color: BRAND.red, cursor: "pointer", fontSize: 18 }}>×</button>}
            </div>
          ))}
        </Card>

        <Card>
          <h3 style={h3Style}>{t("7 · PRICING")}</h3>
          <div className="grid grid-cols-2 md-grid-cols-3 gap-x-4">
            <Field label={t("Overhead %")} hint={t("Fuel, insurance, tools, admin.")}><input style={inputStyle} disabled={locked} type="number" value={q.overheadPct} onChange={(e) => set("overheadPct", Number(e.target.value))} /></Field>
            <Field label={t("Profit margin %")} hint={t("Company default: 25%")}><input style={inputStyle} disabled={locked} type="number" value={q.marginPct} onChange={(e) => set("marginPct", Number(e.target.value))} /></Field>
            <Field label={t("Discount %")} hint={t("e.g. loyalty or referral")}><input style={inputStyle} disabled={locked} type="number" value={q.discountPct} onChange={(e) => set("discountPct", Number(e.target.value))} /></Field>
          </div>
          <Field label={t("Notes for the client (optional)")}><textarea style={Object.assign({}, inputStyle, { minHeight: 60 })} disabled={locked} value={q.notes} onChange={(e) => set("notes", e.target.value)} placeholder={t("Client to select tile color before start date…")} /></Field>
        </Card>

        <Card>
          <div className="flex items-center justify-between flex-wrap gap-2 mb-2">
            <h3 style={Object.assign({}, h3Style, { marginBottom: 0 })}>{t("8 · REPLY TO THE CLIENT")}</h3>
            {!q.replyTemplate && !locked && <Btn small kind="ghost" onClick={startReply}>{t("Write a reply")}</Btn>}
          </div>
          {!q.replyTemplate ? (
            <div style={{ fontSize: 13, color: BRAND.sub }}>{t("A first message for Thumbtack, text or email — with the price range and your questions. The AI assistant writes one for you, or start from the standard reply.")}</div>
          ) : (
            <div>
              {q.aiDraft && q.aiDraft.questions && q.aiDraft.questions.length > 0 && (
                <div style={{ background: BRAND.paper, borderRadius: 8, padding: "9px 12px", fontSize: 12.5, marginBottom: 10 }}>
                  <strong>{t("Still to find out:")}</strong> {q.aiDraft.questions.join(" · ")}
                </div>
              )}
              <Field label={t("Message")} hint={t("{{PRICE_FROM}} becomes the starting price (and {{PRICE_RANGE}} a range) from the quote total, so the reply always matches the numbers.")}>
                <textarea style={Object.assign({}, inputStyle, { minHeight: 170, fontSize: 14 })} disabled={locked} value={q.replyTemplate} onChange={(e) => set("replyTemplate", e.target.value)} />
              </Field>
              <div style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: "0.06em", color: BRAND.sub, fontWeight: 700, marginBottom: 4 }}>{t("What the client will read")}</div>
              <div style={{ background: "#F4F7FB", border: `1px solid ${BRAND.line}`, borderRadius: 10, padding: 12, fontSize: 13.5, whiteSpace: "pre-wrap", marginBottom: 12 }}>{replyText}</div>
              {canSendReply ? (
                <div className="flex gap-2 flex-wrap">
                  <Btn small kind="gold" onClick={async () => { await copyReply(); window.open(q.leadUrl || "https://www.thumbtack.com/", "_blank", "noopener"); }}>{q.leadUrl ? t("Copy & open this lead") : t("Copy & open Thumbtack")}</Btn>
                  <Btn small kind="ghost" onClick={copyReply}>{t("Copy only")}</Btn>
                  {phoneDigits && <a href={"sms:" + phoneDigits + "?&body=" + encodeURIComponent(replyText)} style={{ textDecoration: "none" }}><Btn small kind="ghost">{t("Text it")}</Btn></a>}
                  {q.clientEmail && <a href={"mailto:" + q.clientEmail + "?subject=" + encodeURIComponent("Your project quote from " + COMPANY.name + " (" + q.quoteNo + ")") + "&body=" + encodeURIComponent(replyText)} style={{ textDecoration: "none" }}><Btn small kind="ghost">{t("Email it")}</Btn></a>}
                </div>
              ) : (
                <div style={{ background: "#FBF3DE", color: BRAND.amber, borderRadius: 8, padding: "8px 12px", fontSize: 12.5, fontWeight: 700 }}>{t("Sending unlocks after owner approval — the reply carries a price.")}</div>
              )}
            </div>
          )}
        </Card>
      </div>

      {/* Sticky summary */}
      <div>
        <div style={{ position: "sticky", top: 16 }}>
          <Card style={{ borderTop: `4px solid ${BRAND.gold}` }}>
            <h3 style={Object.assign({}, h3Style, { marginBottom: 12 })}>{t("QUOTE SUMMARY")}</h3>{IS_PLAY_APP && q.reviewNote && <p role="status" style={{ padding: 10, background: "#FBF3DE", marginBottom: 12 }}>{t("Owner feedback —")} {q.reviewNote}</p>}
            {c.total === 0 && !q.aiDraft && (
              <div style={{ background: BRAND.paper, borderRadius: 8, padding: "8px 10px", fontSize: 12.5, color: BRAND.sub, marginBottom: 12 }}>{t("Nothing priced yet. Set the days on site and materials, or use the AI assistant at the top.")}</div>
            )}
            {q.aiDraft && marketFor(q, q.aiDraft.market) && (() => {
              const m = marketFor(q, q.aiDraft.market);
              const pos = c.total <= m.low ? "under" : c.total <= m.high ? "within" : "above";
              const win = priceToWin(q, settings, q.aiDraft.market);
              return (
                <div style={{ border: `1.5px solid ${pos === "above" ? BRAND.red : BRAND.green}`, borderRadius: 8, padding: "8px 10px", fontSize: 12.5, marginBottom: 12 }}>
                  <div style={{ fontWeight: 700, color: BRAND.navy }}>{t("Local market:")} {money(m.low).replace(".00", "")}–{money(m.high).replace(".00", "")}</div>
                  <div style={{ color: pos === "above" ? BRAND.red : BRAND.green, fontWeight: 600 }}>{t("Your price is")} {pos === "under" ? t("under the typical range — competitive") : pos === "within" ? t("inside the typical range") : t("above the typical range")} · {c.realMargin.toFixed(1)}{t("% margin")}</div>
                  {q.aiDraft.pricingNote && <div style={{ color: BRAND.sub, marginTop: 2 }}>{q.aiDraft.pricingNote}</div>}
                  {q.aiDraft.market && q.aiDraft.market.basis && <div style={{ color: BRAND.sub, marginTop: 2, fontSize: 11.5 }}>{t("AI estimate:")} {q.aiDraft.market.basis}</div>}
                  <label style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 6, fontSize: 12, cursor: "pointer" }}>
                    <input type="checkbox" disabled={locked} checked={q.showMarket !== false} onChange={(e) => set("showMarket", e.target.checked)} />{t("Show \"How this compares\" on the client quote")}{pos === "above" ? t(" (hidden while you're above the range)") : ""}
                  </label>
                  {!locked && win && Math.abs(win.marginPct - (Number(q.marginPct) || 0)) > 0.4 && (
                    <div className="mt-2"><Btn small kind="gold" onClick={() => { setDirty(true); setQ((p) => Object.assign({}, p, { marginPct: win.marginPct, discountPct: 0, aiDraft: Object.assign({}, p.aiDraft, { pricingNote: win.note }) })); }}>{t("Price to win (")}{win.marginPct}{t("% margin)")}</Btn></div>
                  )}
                </div>
              );
            })()}
            {q.aiDraft && (
              <div style={{ background: q.aiDraft.confidence === "high" ? "#E2F2E9" : q.aiDraft.confidence === "medium" ? "#FBF3DE" : "#F9E5E3", borderRadius: 8, padding: "8px 10px", fontSize: 12, marginBottom: 12, color: BRAND.ink }}>
                <strong>{t("AI draft ·")} {q.aiDraft.confidence} {t("confidence.")}</strong> {q.aiDraft.needsSiteVisit ? t("Site visit recommended. ") : ""}
                {(q.aiDraft.measurements || []).filter((m) => m.source !== "customer stated").length > 0
                  ? "Verify: " + q.aiDraft.measurements.filter((m) => m.source !== "customer stated").map((m) => m.what + " " + m.value).join("; ") + "."
                  : ""}
                {q.aiDraft.timeline ? <div style={{ marginTop: 4 }}>{t("Customer timing:")} {q.aiDraft.timeline}</div> : null}
                {q.aiDraft.budgetMentioned ? <div style={{ marginTop: 2 }}>{t("Customer budget:")} {q.aiDraft.budgetMentioned}</div> : null}
                {q.aiDraft.risks ? <div style={{ color: BRAND.red, marginTop: 4, fontWeight: 600 }}>{q.aiDraft.risks}</div> : null}
              </div>
            )}
            {isLaborOnly(q) && <div style={{ fontSize: 11.5, fontWeight: 700, color: BRAND.gold, letterSpacing: "0.04em", marginBottom: 6 }}>{t("LABOR ONLY · CLIENT SUPPLIES MATERIALS")}</div>}
            {[["Labor", c.labor], [isLaborOnly(q) ? "Materials (not included)" : "Materials & extras", c.materials], ["Overhead", c.overhead]].map(([l, v]) => (
              <div key={l} className="flex justify-between text-sm mb-1"><span style={{ color: BRAND.sub }}>{t(l)}</span><span>{money(v)}</span></div>
            ))}
            {c.discount > 0 && <div className="flex justify-between text-sm mb-1" style={{ color: BRAND.green }}><span>{t("Discount (")}{q.discountPct}%)</span><span>−{money(c.discount)}</span></div>}
            <div style={{ borderTop: `1.5px solid ${BRAND.line}`, margin: "10px 0" }} />
            <div className="flex justify-between items-baseline">
              <span style={{ fontWeight: 700 }}>{t("Client total")}</span>
              <span style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: 32, fontWeight: 700, color: BRAND.navy }}>{money(c.total)}</span>
            </div>
            <div className="flex justify-between text-sm mt-1" style={{ color: BRAND.sub }}><span>{t("Deposit due (50%)")}</span><span>{money(c.deposit)}</span></div>

            {c.total > 0 && <div style={{ marginTop: 14, background: BRAND.paper, borderRadius: 10, padding: 12 }}>
              <div className="flex justify-between text-sm"><span style={{ color: BRAND.sub }}>{t("Your cost")}</span><span>{money(c.totalCost)}</span></div>
              <div className="flex justify-between text-sm"><span style={{ color: BRAND.sub }}>{t("Profit")}</span><span style={{ fontWeight: 700 }}>{money(c.profit)}</span></div>
              <div style={{ marginTop: 8, height: 8, background: "#E6E2D8", borderRadius: 99, overflow: "hidden" }}>
                <div style={{ width: Math.min(Math.max(c.realMargin, 0), 50) * 2 + "%", height: "100%", background: health.color, transition: "width .3s" }} />
              </div>
              <div style={{ fontSize: 12, marginTop: 6, fontWeight: 700, color: health.color }}>{c.realMargin.toFixed(1)}{t("% margin —")} {health.label}</div>
              <div style={{ fontSize: 11, color: BRAND.sub, marginTop: 2 }}>{t("Profit numbers are internal only — they never appear on the client's quote.")}</div>
            </div>}

            <div className="flex flex-col gap-2 mt-4">
              <Btn kind="gold" onClick={() => onPreview(Object.assign({}, q))}>{t("Preview client quote")}</Btn>
              {!locked && isManager && <Btn disabled={IS_PLAY_APP && saving} onClick={() => save(true, { preview: true })}>{t("Approve & create PDF")}</Btn>}
              {!locked && <Btn kind={isManager ? "ghost" : "primary"} disabled={IS_PLAY_APP && saving} onClick={() => save(true)}>{isManager ? t("Save & approve") : t("Submit for review")}</Btn>}
              {/* Reviewing someone else's work: send it back or kill it,
                  without having to go to the Team & review tab. */}
              {canReview && <Btn kind="danger" onClick={sendBack}>{t("Request changes")}</Btn>}
              {canReview && <Btn kind="ghost" onClick={voidThis}>{t("Void quote")}</Btn>}
              {!locked && <Btn kind="ghost" disabled={IS_PLAY_APP && saving} onClick={() => save(false)}>{t("Save as draft")}</Btn>}
              <Btn kind="ghost" onClick={onCancel}>{t("Back")}</Btn>
            </div>
            {locked && <div style={{ fontSize: 12, color: BRAND.sub, marginTop: 10 }}>{t("This quote is")} {STATUS[q.status].label.toLowerCase()} {t("and locked. Ask the owner to reopen it for edits.")}</div>}
          </Card>
        </div>
      </div>
    </div>
  );
}

/* ================= OWNER: TEAM & REVIEW ================= */
function TeamView({ quotes, users, settings, me, onUpdateQuote, onSaveUsers, onDeleteUser, onDeleteQuote, onSaveSettings, onPreview, onOpen, notify, onReceipt }) {
  const [period, setPeriod] = useState("month");
  const [activity, setActivity] = useState([]);
  useEffect(() => {
    if (CLOUD) {
      const un = col("activity").orderBy("at", "desc").limit(300)
        .onSnapshot((s) => { const a = []; s.forEach((d) => a.push(d.data())); setActivity(a); }, () => {});
      return () => un();
    }
    (async () => setActivity(await sGet("jtpq:activity", [])))();
  }, []);
  const [noteFor, setNoteFor] = useState(null);
  const [note, setNote] = useState("");
  const pending = quotes.filter((q) => q.status === "pending").sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  const who = me ? me.name : "Owner";
  const myRole = roleOf(me);
  const iAmOwner = myRole === "owner";

  /* The join code burns after each use. Clearing someone from the queue
     rotates it, so in practice a code gets one person in and then dies.
     (A true rotate-on-signup would need a server-side function.) */
  const rotateTeamCode = async (reason) => {
    const fresh = (TENANT ? initialsOf(COMPANY.name) : "JTPRO") + "-" + Math.random().toString(36).slice(2, 6).toUpperCase();
    try {
      await onSaveSettings(Object.assign({}, settings, { teamCode: fresh }));
      logActivity(who, "Team code rotated" + (reason ? " (" + reason + ")" : ""));
      return fresh;
    } catch (e) { warn("rotate team code")(e); return null; }
  };

  const act = async (q, status, extra) => {
    const upd = Object.assign({}, q, extra || {}, { status, history: (q.history || []).concat([{ at: new Date().toISOString(), by: who, action: STATUS[status].label }]) });
    await onUpdateQuote(upd);
    notify(`Quote ${q.quoteNo}: ${STATUS[status].label}`);
  };

  /* ---- RECORDING AN OUTCOME ----
     Won and Declined are the two figures the revenue account rests on, so both
     are stamped with the date the client decided and with who recorded it.
     Marking Won asks for the agreed amount, because a price that moved during
     negotiation is the number that actually gets invoiced. */
  const markWon = async (q) => {
    const quoted = computeQuote(q, settings).total;
    const current = typeof q.finalAmount === "number" ? q.finalAmount : quoted;
    const raw = window.prompt(
      "Quote " + q.quoteNo + " — " + (q.clientName || "client") + " accepted and signed.\n\n"
      + "Quoted total: " + money(quoted) + "\n\n"
      + "Enter the final agreed amount. Leave it as it is if the price didn't change.",
      String(Math.round(current * 100) / 100)
    );
    if (raw === null) return;
    const cleaned = String(raw).replace(/[^0-9.\-]/g, "");
    const amount = parseFloat(cleaned);
    if (!isFinite(amount) || amount < 0) return notify(t("That isn't a valid amount — nothing was changed."));
    await act(q, "won", {
      finalAmount: Math.round(amount * 100) / 100,
      decidedAt: new Date().toISOString(),
      decidedBy: who,
      outcomeNote: "",
    });
    logActivity(who, "Marked won" + (amount !== quoted ? " at " + money(amount) : ""), q.quoteNo);
    // Straight to the receipt: record the client's payment and send them a receipt.
    if (onReceipt && q.status !== "won") onReceipt(q);
  };

  const markLost = async (q) => {
    const reason = window.prompt(
      "Quote " + q.quoteNo + " — " + (q.clientName || "client") + " declined.\n\n"
      + "Why? (e.g. price, timing, went with another contractor)"
    );
    if (reason === null) return;
    await act(q, "lost", {
      decidedAt: new Date().toISOString(),
      decidedBy: who,
      outcomeNote: reason.trim(),
      finalAmount: null,
    });
    logActivity(who, "Marked declined" + (reason.trim() ? " — " + reason.trim() : ""), q.quoteNo);
  };

  /* The client came back to the table, or the outcome was recorded in error.
     Reopening clears the decision so it stops counting as booked revenue. */
  const reopen = async (q, status) => {
    if (isDecided(q) && !window.confirm(
      "Reopen quote " + q.quoteNo + "?\n\nIt goes back to " + STATUS[status].label.toLowerCase()
      + " and stops counting as " + (q.status === "won" ? "booked revenue" : "a loss")
      + ". The change is stamped in the quote's history."
    )) return;
    await act(q, status, { decidedAt: null, decidedBy: null, finalAmount: null, outcomeNote: "" });
    logActivity(who, "Reopened to " + STATUS[status].label.toLowerCase(), q.quoteNo);
  };

  /* Void keeps the record but takes the quote out of circulation: no
     printing, no pipeline, no revenue. Reversible, unlike delete. */
  const voidQuote = async (q) => {
    if (!window.confirm("Void quote " + q.quoteNo + " for " + (q.clientName || "this client") + "?\n\nVoiding is permanent. The quote is frozen for good — it can't be edited, printed, or brought back, and it stops counting toward any total. The record stays so you can always show what was quoted.\n\nOnly deleting it (owner only) removes it entirely.")) return;
    const reason = window.prompt("Why is quote " + q.quoteNo + " being voided?\n(e.g. duplicate, client cancelled, priced in error)");
    if (reason === null) return;
    const upd = Object.assign({}, q, {
      status: "void",
      voidReason: reason.trim(),
      voidedAt: new Date().toISOString(),
      voidedBy: who,
      prevStatus: q.status,
      history: (q.history || []).concat([{ at: new Date().toISOString(), by: who, action: "Voided" + (reason.trim() ? " — " + reason.trim() : "") }]),
    });
    await onUpdateQuote(upd);
    logActivity(who, "Voided quote", q.quoteNo);
    notify(`Quote ${q.quoteNo} voided`);
  };

  /* Erases the quote outright. Owner only — assistants void instead. */
  const removeQuote = async (q) => {
    if (!iAmOwner) return notify(t("Only the owner can permanently delete a quote."));
    if (!window.confirm("Permanently delete quote " + q.quoteNo + " for " + (q.clientName || "this client") + "?\n\nThis erases it from the database. It cannot be undone and leaves no record of what was quoted.\n\nIf you only want it out of the way, cancel and use Void instead.")) return;
    if (!window.confirm("Last check — delete " + q.quoteNo + " forever?")) return;
    try {
      await onDeleteQuote(q.id);
      logActivity(who, "Permanently deleted quote", q.quoteNo);
      notify(`Quote ${q.quoteNo} deleted`);
    } catch (e) { warn("delete quote")(e); notify(t("Could not delete that quote.")); }
  };

  /* Deleting a profile is for tidying up junk accounts. It does NOT revoke
     a sign-in — the person could register again and land back in the queue.
     To keep someone out for good, Decline instead. */
  const removeUser = async (u) => {
    if (!iAmOwner) return notify(t("Only the owner can remove team members."));
    if (u.role === "owner") return notify(t("The owner account can't be removed."));
    if (me && u.id === me.id) return notify(t("You can't remove your own account."));
    const theirs = quotes.filter((q) => q.createdBy === u.id).length;
    const msg = "Remove " + u.name + " from the team?\n\n"
      + (theirs ? "Their " + theirs + " quote(s) stay in the system and keep their name on them.\n\n" : "")
      + "This clears the profile but does not delete their login. If they sign up again they'll reappear as a pending request. To keep them locked out permanently, use Decline instead.";
    if (!window.confirm(msg)) return;
    try {
      await onDeleteUser(u.id);
      logActivity(who, "Removed account: " + u.name);
      notify(`${u.name} removed`);
    } catch (e) {
      warn("remove user")(e);
      notify(t("Could not remove that account."));
    }
  };

  // Never approved yet: inactive and not explicitly declined.
  const awaiting = Object.values(users)
    .filter((u) => u.role !== "owner" && u.active !== true && u.declined !== true)
    .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));

  const associates = Object.values(users);
  const perAssociate = associates.map((u) => {
    const mine = quotes.filter((q) => q.createdBy === u.id && !isVoid(q));
    const qs = mine.filter((q) => inPeriod(q.createdAt, period));
    let pipeline = 0;
    qs.forEach((q) => {
      if (OPEN_STATUSES.includes(q.status)) pipeline += computeQuote(q, settings).total;
    });
    // Credited in the period they closed it, at the amount actually agreed.
    const won = mine
      .filter((q) => q.status === "won" && inPeriod(decidedDate(q), period))
      .reduce((sum, q) => sum + wonValue(q, settings), 0);
    return { u, count: qs.length, pipeline, won };
  });

  const h2Style = { fontFamily: "'Barlow Condensed', sans-serif", fontSize: 26, fontWeight: 700, color: BRAND.navy, letterSpacing: "0.03em", marginBottom: 12 };
  /* Still waiting on the client — these are the ones needing a decision. */
  const outcomeQuotes = quotes
    .filter((q) => ["approved", "sent", "negotiating"].includes(q.status))
    .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
  /* Already decided, newest first, so a wrong call can be corrected. */
  const decided = quotes
    .filter((q) => isDecided(q) && !isVoid(q))
    .sort((a, b) => new Date(decidedDate(b)) - new Date(decidedDate(a)));
  const voided = quotes.filter(isVoid).sort((a, b) => new Date(b.voidedAt || 0) - new Date(a.voidedAt || 0));

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 style={h2Style}>{t("NEEDS YOUR REVIEW")} {pending.length > 0 && <span style={{ background: BRAND.gold, color: BRAND.navy, borderRadius: 99, padding: "2px 12px", fontSize: 16, marginLeft: 6 }}>{pending.length}</span>}
        </h2>
        {pending.length === 0 ? (
          <Card><div style={{ color: BRAND.sub, fontSize: 14 }}>{t("Nothing waiting. New quotes from associates will appear here for approval before they can be sent.")}</div></Card>
        ) : pending.map((q) => {
          const c = computeQuote(q, settings);
          const health = marginHealth(c.realMargin);
          return (
            <Card key={q.id} style={{ marginBottom: 10 }}>
              <div className="flex justify-between flex-wrap gap-2 items-start">
                <div>
                  <div style={{ fontWeight: 700 }}>{q.quoteNo} · {q.clientName} — {q.jobTitle || q.category}</div>
                  <div style={{ fontSize: 13, color: BRAND.sub }}>By {users[q.createdBy] ? users[q.createdBy].name : t("Unknown")} · {fmtDate(q.createdAt)} {t("· Crew of")} {q.crew}, {q.days} {t("day(s)")}</div>
                  <div style={{ fontSize: 13, marginTop: 4 }}>{t("Total")} <strong>{money(c.total)}</strong> {t("· Cost")} {money(c.totalCost)} · <span style={{ color: health.color, fontWeight: 700 }}>{c.realMargin.toFixed(1)}{t("% margin")}</span>
                  </div>
                </div>
                <div className="flex gap-2 flex-wrap">
                  <Btn small kind="ghost" onClick={() => onPreview(q)}>{t("Preview")}</Btn>
                  <Btn small kind="ghost" onClick={() => onOpen(q)}>{t("Edit")}</Btn>
                  <Btn small kind="gold" onClick={() => act(q, "approved", { reviewNote: "" })}>{t("Approve")}</Btn>
                  <Btn small kind="danger" onClick={() => { setNoteFor(q.id); setNote(""); }}>{t("Request changes")}</Btn>
                  <Btn small kind="ghost" onClick={() => voidQuote(q)}>{t("Void")}</Btn>
                </div>
              </div>
              {noteFor === q.id && (
                <div className="flex gap-2 mt-3 flex-wrap">
                  <input style={Object.assign({}, inputStyle, { flex: 1, minWidth: 200 })} placeholder={t("What should they change? e.g. Margin too thin — raise to 22%")} value={note} onChange={(e) => setNote(e.target.value)} />
                  <Btn small onClick={() => { act(q, "changes", { reviewNote: note }); setNoteFor(null); }}>{t("Send back")}</Btn>
                </div>
              )}
            </Card>
          );
        })}
      </div>

      {/* ---- ACCOUNTS AWAITING APPROVAL ---- */}
      <div>
        <h2 style={h2Style}>{t("ACCOUNTS AWAITING APPROVAL")}{awaiting.length > 0 && <span style={{ background: BRAND.gold, color: BRAND.navy, borderRadius: 99, padding: "2px 10px", fontSize: 13, marginLeft: 10 }}>{awaiting.length}</span>}
        </h2>
        <Card style={{ padding: 14, marginBottom: 12, background: "#FBF3DE", border: "none" }}>
          <div className="flex justify-between items-center flex-wrap gap-2">
            <div>
              <div style={{ fontSize: 12, textTransform: "uppercase", letterSpacing: "0.08em", color: BRAND.sub, fontWeight: 700, fontFamily: "'Barlow Condensed', sans-serif" }}>{t("Current team code")}</div>
              <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: 26, fontWeight: 700, color: BRAND.navy, letterSpacing: "0.06em" }}>
                {settings && settings.requireTeamCode ? (settings.teamCode || "—") : t("Not required")}
              </div>
              <div style={{ fontSize: 12, color: BRAND.sub, marginTop: 2 }}>
                {settings && settings.requireTeamCode
                  ? t("Changes automatically each time you approve or decline someone. Give the current code to one new hire at a time.")
                  : t("Turn on “require team code” in Settings to stop strangers from signing up at all.")}
              </div>
            </div>
            {settings && settings.requireTeamCode && (
              <Btn small kind="ghost" onClick={async () => {
                const nc = await rotateTeamCode("manual");
                notify(nc ? `New team code: ${nc}` : t("Could not change the code."));
              }}>{t("Rotate now")}</Btn>
            )}
          </div>
        </Card>
        {awaiting.length === 0 ? (
          <Card style={{ padding: 18 }}>
            <div style={{ fontSize: 14, color: BRAND.sub }}>{t("Nobody is waiting. New sign-ups land here and can't see or build anything until you approve them.")}</div>
          </Card>
        ) : (
          <div className="grid md-grid-cols-2 gap-3">
            {awaiting.map((u) => (
              <Card key={u.id} style={{ borderLeft: `4px solid ${BRAND.gold}` }}>
                <div style={{ fontWeight: 700, fontSize: 15 }}>{u.name}</div>
                <div style={{ fontSize: 13, color: BRAND.sub, marginBottom: 2 }}>{u.email || u.username}</div>
                <div style={{ fontSize: 12, color: BRAND.sub }}>{t("Signed up")} {fmtDate(u.createdAt)}</div>
                <div className="flex gap-2 mt-3 flex-wrap">
                  <Btn small kind="gold" onClick={async () => {
                    const next = Object.assign({}, users);
                    next[u.id] = Object.assign({}, u, { active: true, declined: false, approvedAt: new Date().toISOString() });
                    await onSaveUsers(next);
                    logActivity(who, "Approved account: " + u.name);
                    const nc = await rotateTeamCode("after approving " + u.name);
                    notify(nc ? `${u.name} approved · new team code ${nc}` : `${u.name} approved — they can build quotes now`);
                  }}>{t("Approve")}</Btn>
                  <Btn small kind="ghost" onClick={async () => {
                    if (!window.confirm(`Decline ${u.name}? They keep their login but stay locked out.`)) return;
                    const next = Object.assign({}, users);
                    next[u.id] = Object.assign({}, u, { active: false, declined: true });
                    await onSaveUsers(next);
                    logActivity(who, "Declined account: " + u.name);
                    const nc = await rotateTeamCode("after declining " + u.name);
                    notify(nc ? `${u.name} declined · new team code ${nc}` : `${u.name} declined`);
                  }}>{t("Decline")}</Btn>
                  {iAmOwner && <Btn small kind="ghost" onClick={() => removeUser(u)}>{t("Remove")}</Btn>}
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      <div>
        <div className="flex items-center justify-between flex-wrap gap-2 mb-3">
          <h2 style={Object.assign({}, h2Style, { marginBottom: 0 })}>{t("TEAM PERFORMANCE")}</h2>
          <select style={Object.assign({}, inputStyle, { width: "auto", padding: "8px 10px" })} value={period} onChange={(e) => setPeriod(e.target.value)}>
            {PERIODS.map(([k, l]) => <option key={k} value={k}>{t(l)}</option>)}
          </select>
        </div>
        <div className="grid md-grid-cols-2 gap-3">
          {perAssociate.map(({ u, count, pipeline, won }) => (
            <Card key={u.id}>
              <div className="flex justify-between items-start">
                <div>
                  <div style={{ fontWeight: 700, fontSize: 15 }}>
                    {u.name}{" "}
                    {u.role === "owner" && <span style={{ color: BRAND.gold, fontSize: 12 }}>{t("★ Owner")}</span>}
                    {u.role === "assistant" && <span style={{ background: BRAND.navySoft, color: "#fff", fontSize: 11, fontWeight: 700, borderRadius: 99, padding: "2px 8px", letterSpacing: "0.04em" }}>{t("ASSISTANT")}</span>}
                  </div>
                  <div style={{ fontSize: 12, color: BRAND.sub }}>@{u.username} {t("· joined")} {fmtDate(u.createdAt)}</div>
                </div>
                {/* Deactivating, promoting and removing are the owner's alone. */}
                {u.role !== "owner" && iAmOwner && (
                  <div className="flex gap-2 flex-wrap justify-end">
                  <Btn small kind={u.active !== true ? "gold" : "danger"} onClick={async () => {
                    const turningOn = u.active !== true;
                    const next = Object.assign({}, users);
                    // `declined` keeps a switched-off account out of the
                    // approval queue, so it can't quietly reappear there.
                    next[u.id] = Object.assign({}, u, { active: turningOn, declined: !turningOn });
                    await onSaveUsers(next);
                    logActivity(who, (turningOn ? "Reactivated" : "Deactivated") + " account: " + u.name);
                    notify(turningOn ? `${u.name} reactivated` : `${u.name} deactivated`);
                  }}>{u.active !== true ? t("Reactivate") : t("Deactivate")}</Btn>
                  <Btn small kind="ghost" onClick={async () => {
                    const up = u.role === "assistant";
                    const nextRole = up ? "associate" : "assistant";
                    if (!window.confirm(up
                      ? `Return ${u.name} to a regular associate?\n\nThey'll lose the ability to review and approve quotes, and will only see their own work again.`
                      : `Make ${u.name} an assistant?\n\nThey'll be able to see and approve every associate's quotes, clear the signup queue, and read the activity log.\n\nThey will NOT be able to change roles, remove people, edit pricing, or delete quotes — those stay yours.`)) return;
                    const next = Object.assign({}, users);
                    next[u.id] = Object.assign({}, u, { role: nextRole });
                    await onSaveUsers(next);
                    logActivity(who, (up ? "Demoted to associate: " : "Promoted to assistant: ") + u.name);
                    notify(up ? `${u.name} is now an associate` : `${u.name} is now an assistant`);
                  }}>{u.role === "assistant" ? t("Make associate") : t("Make assistant")}</Btn>
                  <Btn small kind="ghost" onClick={() => removeUser(u)}>{t("Remove")}</Btn>
                  </div>
                )}
              </div>
              <div className="grid grid-cols-3 gap-2 mt-3 text-center">
                {[["Quotes", count], ["Pipeline", money(pipeline)], ["Won", money(won)]].map(([l, v]) => (
                  <div key={l} style={{ background: BRAND.paper, borderRadius: 8, padding: "8px 4px" }}>
                    <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 700, fontSize: 17, color: BRAND.navy }}>{v}</div>
                    <div style={{ fontSize: 11, color: BRAND.sub, textTransform: "uppercase", letterSpacing: "0.06em" }}>{l}</div>
                  </div>
                ))}
              </div>
              {u.active === false && <div style={{ fontSize: 12, color: BRAND.red, marginTop: 8, fontWeight: 600 }}>{t("Account deactivated — cannot sign in.")}</div>}
            </Card>
          ))}
        </div>
      </div>

      <div>
        <h2 style={h2Style}>{t("AWAITING A DECISION")}{outcomeQuotes.length > 0 && <span style={{ background: BRAND.gold, color: BRAND.navy, borderRadius: 99, padding: "2px 12px", fontSize: 16, marginLeft: 10 }}>{outcomeQuotes.length}</span>}
        </h2>
        <div className="flex flex-col gap-2">
          {outcomeQuotes.map((q) => {
            const age = Math.floor((Date.now() - new Date(q.createdAt)) / 864e5);
            return (
              <Card key={q.id} style={{ padding: 12 }}>
                <div className="flex justify-between items-center flex-wrap gap-2">
                  <div style={{ fontSize: 14 }}>
                    <div><strong>{q.quoteNo}</strong> · {q.clientName} · {money(computeQuote(q, settings).total)} <Badge status={q.status} /></div>
                    <div style={{ fontSize: 12, color: BRAND.sub, marginTop: 2 }}>{t("Quoted")} {fmtDate(q.createdAt)}{age > 0 ? " · " + age + " day" + (age === 1 ? "" : "s") + " ago" : ""}
                      {users[q.createdBy] ? " · by " + users[q.createdBy].name : ""}
                    </div>
                  </div>
                  <div className="flex gap-2 flex-wrap justify-end">
                    {q.status === "approved" && <Btn small onClick={() => act(q, "sent")}>{t("Mark sent")}</Btn>}
                    {q.status !== "negotiating" && <Btn small kind="ghost" onClick={() => act(q, "negotiating")}>{t("Negotiating")}</Btn>}
                    <Btn small kind="gold" onClick={() => markWon(q)}>{t("Won")}</Btn>
                    <Btn small kind="ghost" onClick={() => markLost(q)}>{t("Declined")}</Btn>
                    <Btn small kind="ghost" onClick={() => voidQuote(q)}>{t("Void")}</Btn>
                  </div>
                </div>
              </Card>
            );
          })}
          {outcomeQuotes.length === 0 && <Card><div style={{ color: BRAND.sub, fontSize: 14 }}>{t("Nothing waiting on a client. Approved, sent and in-negotiation quotes appear here until you record whether the job was won or declined.")}</div></Card>}
        </div>
      </div>

      {/* ---- RECORDED OUTCOMES ---- */}
      <div>
        <h2 style={h2Style}>{t("RECORDED OUTCOMES")}</h2>
        {decided.length === 0 ? (
          <Card><div style={{ color: BRAND.sub, fontSize: 14 }}>{t("Nothing decided yet. Once a job is marked Won it counts as booked revenue in the month the client signed — not the month the quote was written.")}</div></Card>
        ) : (
          <div className="flex flex-col gap-2">
            {decided.slice(0, 25).map((q) => {
              const quoted = computeQuote(q, settings).total;
              const value = wonValue(q, settings);
              const moved = q.status === "won" && typeof q.finalAmount === "number" && q.finalAmount !== quoted;
              return (
                <Card key={q.id} style={{ padding: 12, borderLeft: `4px solid ${q.status === "won" ? BRAND.green : BRAND.line}` }}>
                  <div className="flex justify-between items-center flex-wrap gap-2">
                    <div style={{ fontSize: 14 }}>
                      <div>
                        <strong>{q.quoteNo}</strong> · {q.clientName} · {money(q.status === "won" ? value : quoted)} <Badge status={q.status} />
                      </div>
                      <div style={{ fontSize: 12, color: BRAND.sub, marginTop: 2 }}>
                        {q.status === "won" ? t("Signed") : t("Declined")} {fmtDate(decidedDate(q))}
                        {q.decidedBy ? " · recorded by " + q.decidedBy : ""}
                        {moved ? " · quoted " + money(quoted) : ""}
                        {q.outcomeNote ? " — " + q.outcomeNote : ""}
                      </div>
                    </div>
                    <div className="flex gap-2 flex-wrap justify-end">
                      {q.status === "won" && <Btn small kind="gold" onClick={() => onReceipt && onReceipt(q)}>{paymentsOf(q).length ? "Receipts (" + paymentsOf(q).length + ")" : t("Record payment")}</Btn>}
                      {q.status === "won" && <Btn small kind="ghost" onClick={() => markWon(q)}>{t("Edit amount")}</Btn>}
                      {q.status === "lost" && <Btn small kind="gold" onClick={() => markWon(q)}>{t("Actually won")}</Btn>}
                      <Btn small kind="ghost" onClick={() => reopen(q, "negotiating")}>{t("Reopen")}</Btn>
                    </div>
                  </div>
                </Card>
              );
            })}
            {decided.length > 25 && (
              <div style={{ fontSize: 12, color: BRAND.sub, padding: "4px 2px" }}>{t("Showing the 25 most recent. Everything else is in the quote list, filtered by Won or Declined.")}</div>
            )}
          </div>
        )}
      </div>

      {/* ---- VOIDED QUOTES ---- */}
      <div>
        <h2 style={h2Style}>{t("VOIDED QUOTES")}{voided.length > 0 && <span style={{ background: "#EDE7DC", color: "#7A6A55", borderRadius: 99, padding: "2px 10px", fontSize: 13, marginLeft: 10 }}>{voided.length}</span>}
        </h2>
        {voided.length === 0 ? (
          <Card style={{ padding: 18 }}>
            <div style={{ fontSize: 14, color: BRAND.sub }}>{t("Nothing voided. Voiding is permanent — a voided quote is frozen for good, drops out of every total, and can't be printed or reopened. The record stays so you can always show what was quoted and why it was pulled.")}</div>
          </Card>
        ) : (
          <div className="flex flex-col gap-2">
            {voided.map((q) => (
              <Card key={q.id} style={{ padding: 12, opacity: 0.85, borderLeft: "4px solid #C9BDA6" }}>
                <div className="flex justify-between items-start flex-wrap gap-2">
                  <div style={{ fontSize: 14 }}>
                    <div><strong style={{ textDecoration: "line-through" }}>{q.quoteNo}</strong> · {q.clientName} · {money(computeQuote(q, settings).total)} <Badge status="void" /></div>
                    <div style={{ fontSize: 12, color: BRAND.sub, marginTop: 3 }}>{t("Voided by")} {q.voidedBy || "—"}{q.voidedAt ? " · " + fmtDate(q.voidedAt) : ""}{q.voidReason ? " · " + q.voidReason : ""}
                    </div>
                  </div>
                  <div className="flex gap-2 flex-wrap items-center">
                    <span style={{ fontSize: 12, color: "#7A6A55", fontWeight: 600 }}>{t("Permanently voided")}</span>
                    {iAmOwner && <Btn small kind="danger" onClick={() => removeQuote(q)}>{t("Delete forever")}</Btn>}
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      <div>
        <h2 style={h2Style}>{t("ACTIVITY LOG")}</h2>
        <Card style={{ maxHeight: 340, overflowY: "auto", padding: 0 }}>
          {activity.length === 0
            ? <div style={{ padding: 16, color: BRAND.sub, fontSize: 14 }}>{t("Every sign-in, draft, edit, preview, and print will be recorded here — nothing happens in")} {PRODUCT} {t("without a trace.")}</div>
            : activity.map((a, i) => (
              <div key={i} style={{ padding: "8px 16px", borderBottom: `1px solid ${BRAND.line}`, fontSize: 13 }}>
                <strong>{a.by}</strong> — {a.action}{a.quoteNo ? ` (${a.quoteNo})` : ""} <span style={{ color: BRAND.sub, fontSize: 12 }}>· {new Date(a.at).toLocaleString()}</span>
              </div>
            ))}
        </Card>
      </div>
    </div>
  );
}

/* ================= OWNER: SETTINGS ================= */
/* A logo for the letterhead: shrunk to fit and kept small enough to live in
   the settings record. */
function shrinkLogo(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => {
      const img = new Image();
      img.onload = () => {
        const k = Math.min(1, 480 / img.width, 200 / img.height);
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        let out = c.toDataURL("image/png");
        if (out.length > 160000) { const g = c.getContext("2d"); const bg = document.createElement("canvas"); bg.width = c.width; bg.height = c.height; const bx = bg.getContext("2d"); bx.fillStyle = "#fff"; bx.fillRect(0, 0, c.width, c.height); bx.drawImage(c, 0, 0); out = bg.toDataURL("image/jpeg", 0.85); }
        if (out.length > 200000) return reject(new Error("That logo is too detailed. Try a simpler PNG or JPG."));
        resolve(out);
      };
      img.onerror = () => reject(new Error("Couldn't read that image."));
      img.src = r.result;
    };
    r.onerror = () => reject(new Error("Couldn't read that file."));
    r.readAsDataURL(file);
  });
}

function CompanyProfileCard({ s, setS }) {
  const p = Object.assign({}, JTPRO_DEFAULTS_FOR(s), s.profile || {});
  const setP = (k, v) => setS(Object.assign({}, s, { profile: Object.assign({}, s.profile || {}, { [k]: v }) }));
  const [err, setErr] = useState("");
  const logoRef = useRef(null);
  const row = (k, label, ph, hint) => <Field label={label} hint={hint}><input style={inputStyle} value={p[k] || ""} onChange={(e) => setP(k, e.target.value)} placeholder={ph} /></Field>;
  return (
    <Card style={{ marginBottom: 14 }}>
      <h3 style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: 20, fontWeight: 700, color: BRAND.navy, marginBottom: 4 }}>{t("COMPANY PROFILE")}</h3>
      <div style={{ fontSize: 12.5, color: BRAND.sub, marginBottom: 12 }}>{t("This is what clients see on every quote, PDF and reply.")}</div>
      <div className="flex items-center gap-3" style={{ marginBottom: 14 }}>
        {p.logo
          ? <img src={p.logo} alt={t("Logo")} style={{ maxHeight: 60, maxWidth: 180, objectFit: "contain", border: "1px solid " + BRAND.line, borderRadius: 8, padding: 4, background: "#fff" }} />
          : <div style={{ width: 60, height: 60, background: BRAND.gold, borderRadius: 10, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 700, fontSize: 24, color: BRAND.navy }}>{initialsOf(p.name)}</div>}
        <div className="flex gap-2 flex-wrap">
          <Btn small kind="ghost" onClick={() => logoRef.current && logoRef.current.click()}>{p.logo ? t("Change logo") : t("Upload logo")}</Btn>
          {p.logo && <Btn small kind="ghost" onClick={() => setP("logo", "")}>{t("Remove")}</Btn>}
        </div>
        <input ref={logoRef} type="file" accept="image/*" style={{ display: "none" }} onChange={async (e) => {
          setErr(""); const f = e.target.files && e.target.files[0]; e.target.value = "";
          if (!f) return; try { setP("logo", await shrinkLogo(f)); } catch (x) { setErr(x.message); }
        }} />
      </div>
      {err && <div style={{ color: BRAND.red, fontSize: 12.5, marginBottom: 10 }}>{err}</div>}
      {row(t("name"), t("Company name"), t("Lone Star Remodeling LLC"))}
      {row(t("tag"), t("Tagline"), t("Licensed & Insured · Residential & Commercial"))}
      <div className="grid md-grid-cols-2 gap-x-4">
        {row(t("phone"), t("Phone"), "(281) 000-0000")}
        {row(t("email"), t("Email"), t("office@yourcompany.com"))}
        {row(t("site"), t("Website"), t("yourcompany.com"))}
        {row(t("signer"), t("Sign replies as"), t("First name"), t("Ends every client reply, e.g. '— Mike'."))}
      </div>
      {row(t("area"), t("Base / service area"), t("Katy, TX · Serving Greater Houston"))}
      {row(t("cities"), t("Cities served (optional)"), t("Houston · Katy · Sugar Land · Cypress"), t("Prints under your name on the quote, and tells the AI where you work."))}
    </Card>
  );
}
/* ---------- Thumbtack (and other lead sites) connection ----------
   Thumbtack only lets approved partners into its systems, so leads are
   connected the dependable way: Thumbtack emails each new lead to the
   contractor's Gmail, and a small script in their own Google account
   hands it to S-I-Quotespro, which drafts the quote and the reply.
   The contractor picks whether replies go out automatically. */
async function mergeSettings(patch) {
  await col("settings").doc("company").set(patch, { merge: true });
}
function ThumbtackSetup({ settings, onPatch, quotes, compact, onDismiss }) {
  const st = settings || {};
  const mode = st.leadReplyMode || "";
  const [step, setStep] = useState(mode ? 2 : 1);
  const [copied, setCopied] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const fullKey = st.ingestKey ? TENANT + "." + st.ingestKey : "";
  const endpoint = window.location.origin + "/api/ingest-lead";
  const lastLead = Object.values(quotes || {}).filter((q) => q.fromInbox).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))[0];
  const instant = "Hi! Thanks for reaching out to " + COMPANY.name + ". We got your request and are putting together a price for you right now — you'll have it shortly. If you have photos of the job, send them here and we'll make it even more accurate. — " + (COMPANY.signer || COMPANY.name);
  const copy = async (txt, what) => { try { await navigator.clipboard.writeText(txt); } catch { window.prompt("Copy this:", txt); } setCopied(what); setTimeout(() => setCopied(""), 2500); };
  const ensureKey = async () => { if (st.ingestKey) return st.ingestKey; const k = randomKey(); await onPatch({ ingestKey: k }); return k; };
  const copyScript = async () => {
    setErr(""); setBusy(true);
    try {
      const key = await ensureKey();
      const r = await fetch("/integrations/leads-for-contractors.gs", { cache: "no-store" });
      if (!r.ok) throw new Error("Couldn't load the script. Check your connection and try again.");
      const code = (await r.text()).replace("PASTE_ENDPOINT_HERE", endpoint).replace("PASTE_COMPANY_KEY_HERE", TENANT + "." + key);
      await copy(code, "script");
    } catch (e) { setErr(e.message); }
    setBusy(false);
  };
  const choose = async (m) => { await onPatch({ leadReplyMode: m }); setStep(2); };
  const box = { border: "1px solid " + BRAND.line, borderRadius: 10, padding: 12, marginBottom: 10, background: "#fff" };
  const num = (n, on) => <span style={{ display: "inline-flex", width: 24, height: 24, borderRadius: 99, background: on ? BRAND.gold : BRAND.line, color: BRAND.navy, fontWeight: 700, fontSize: 13, alignItems: "center", justifyContent: "center", marginRight: 8, flexShrink: 0 }}>{n}</span>;
  const head = (n, title) => <div style={{ display: "flex", alignItems: "center", fontWeight: 700, color: BRAND.navy, fontSize: 15, marginBottom: 6 }}>{num(n, step >= n)}{title}</div>;
  const li = { fontSize: 13.5, color: BRAND.ink, marginBottom: 4, lineHeight: 1.45 };
  return (
    <Card style={{ marginBottom: 14, borderTop: "4px solid " + BRAND.gold }}>
      <div className="flex items-center justify-between flex-wrap gap-2" style={{ marginBottom: 6 }}>
        <h3 style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: 22, fontWeight: 700, color: BRAND.navy, margin: 0 }}>{t("CONNECT YOUR THUMBTACK LEADS")}</h3>
        {onDismiss && <button onClick={onDismiss} style={{ background: "none", border: "none", color: BRAND.sub, fontSize: 12.5, textDecoration: "underline", cursor: "pointer" }}>{t("I'll do this later")}</button>}
      </div>
      <div style={{ fontSize: 13, color: BRAND.sub, marginBottom: 12 }}>{t("Every new Thumbtack lead becomes an AI-drafted quote with a reply written for the customer — usually within 5 minutes. Takes about 5 minutes to set up. Works for Angi, HomeAdvisor, Yelp and Bark lead emails too.")}</div>
      {lastLead && <div style={{ background: "#E8F4EC", color: BRAND.green, borderRadius: 8, padding: "8px 12px", fontSize: 13, fontWeight: 700, marginBottom: 10 }}>{t("✅ Connected — last lead filed")} {fmtDate(lastLead.createdAt)} ({lastLead.quoteNo}).</div>}

      <div style={box}>
        {head(1, "How do you want to answer new leads?")}
        <div className="grid md-grid-cols-2 gap-2">
          {[["auto", "⚡ Auto-reply", "Fastest — the first pro to answer usually wins. Thumbtack sends your instant reply the second a lead arrives, and when the lead includes the customer's email, your AI quote reply is emailed to them automatically."],
            ["manual", "✋ I'll review first", "The AI drafts the quote and the reply; you check the price and tap \"Copy & open this lead\" to send it in Thumbtack. Nothing goes out without you."]].map(([k, t, d]) => (
            <button key={k} onClick={() => choose(k)} style={{ textAlign: "left", border: "2px solid " + (mode === k ? BRAND.gold : BRAND.line), background: mode === k ? "#FBF3DE" : "#fff", borderRadius: 10, padding: 12, cursor: "pointer" }}>
              <div style={{ fontWeight: 700, color: BRAND.navy, fontSize: 14.5 }}>{t} {mode === k ? "✓" : ""}</div>
              <div style={{ fontSize: 12.5, color: BRAND.sub, marginTop: 4 }}>{d}</div>
            </button>
          ))}
        </div>
        <div style={{ fontSize: 11.5, color: BRAND.sub, marginTop: 6 }}>{t("You can change this any time in Settings.")}</div>
      </div>

      {(step >= 2 || !compact) && <React.Fragment>
        <div style={box}>
          {head(2, "Have Thumbtack email you every new lead")}
          <ol style={{ paddingLeft: 18, margin: 0 }}>
            <li style={li}>{t("In the Thumbtack Pro app or thumbtack.com, open")} <strong>{t("Settings → Notifications")}</strong>.</li>
            <li style={li}>{t("Turn")} <strong>{t("Email")}</strong> {t("on for")} <strong>{t("new leads")}</strong> {t("and")} <strong>{t("new messages")}</strong>.</li>
            <li style={li}>{t("Check the email on your Thumbtack account is a")} <strong>{t("Gmail")}</strong> {t("address. If it's a business address, forward it to a Gmail (or change it in Thumbtack's account settings).")}</li>
          </ol>
        </div>

        <div style={box}>
          {head(3, "Connect your Gmail (one-time, about 3 minutes)")}
          <ol style={{ paddingLeft: 18, margin: "0 0 10px" }}>
            <li style={li}>{t("Tap")} <strong>{t("Copy my lead script")}</strong> {t("— it's already filled in with your company's private key.")}</li>
            <li style={li}>{t("Tap")} <strong>{t("Open Google Apps Script")}</strong>{t(", signed in to that same Gmail. A blank project opens.")}</li>
            <li style={li}>{t("Select everything in the editor, delete it, and")} <strong>{t("paste")}</strong>{t(". Click the")} <strong>{t("💾 Save")}</strong> {t("icon.")}</li>
            <li style={li}>{t("In the box next to")} <strong>{t("Debug")}</strong>{t(", pick")} <strong>{t("setup")}</strong>{t(", then click")} <strong>{t("▶ Run")}</strong>.</li>
            <li style={li}>{t("Google asks for permission: choose your account →")} <strong>{t("Advanced")}</strong> → <strong>{t("Go to project (unsafe)")}</strong> → <strong>{t("Allow")}</strong>{t(". (It's \"unsafe\" only because it's your own private script, not a published app.)")}</li>
          </ol>
          <div className="flex gap-2 flex-wrap">
            <Btn small kind="gold" disabled={busy} onClick={copyScript}>{copied === "script" ? t("✓ Copied — now open Apps Script") : busy ? t("Preparing…") : t("📋 Copy my lead script")}</Btn>
            <a href="https://script.google.com/home/projects/create" target="_blank" rel="noopener" style={{ textDecoration: "none" }}><Btn small kind="ghost">{t("Open Google Apps Script ↗")}</Btn></a>
          </div>
          {err && <div style={{ color: BRAND.red, fontSize: 12.5, marginTop: 6 }}>{err}</div>}
          <div style={{ fontSize: 11.5, color: BRAND.sub, marginTop: 8 }}>{t("Within a few seconds the log says \"✅ CONNECTED\" — then you can close the page; it checks every 5 minutes in the background. Easiest on a computer: Google's script editor is hard to use on a phone. Leads show up on your dashboard with an AI-DRAFTED tag and a phone alert. To stop it later, run")} <strong>{t("stopConnector")}</strong> {t("in the same project.")}</div>
        </div>

        {mode === "auto" && <div style={box}>
          {head(4, "Turn on Thumbtack's instant reply")}
          <div style={li}>{t("Thumbtack can answer every lead the moment it arrives. In Thumbtack, open")} <strong>{t("Settings")}</strong> {t("and look for")} <strong>{t("Instant response")}</strong> {t("(sometimes called auto-reply or saved replies), turn it on, and paste this message:")}</div>
          <div style={{ background: "#F4F7FB", border: "1px solid " + BRAND.line, borderRadius: 8, padding: 10, fontSize: 13, whiteSpace: "pre-wrap", margin: "6px 0" }}>{instant}</div>
          <Btn small kind="ghost" onClick={() => copy(instant, "instant")}>{copied === "instant" ? t("✓ Copied") : t("Copy message")}</Btn>
          <div style={{ fontSize: 11.5, color: BRAND.sub, marginTop: 6 }}>{t("Then send the full AI quote reply from the lead in S-I-Quotespro (one tap: Copy & open this lead).")}</div>
        </div>}

        {!compact && fullKey && <details style={{ fontSize: 12.5, color: BRAND.sub }}>
          <summary style={{ cursor: "pointer" }}>{t("Advanced: endpoint and key")}</summary>
          <div style={{ marginTop: 6 }}>{t("ENDPOINT:")} <code>{endpoint}</code></div>
          <div>{t("COMPANY_KEY:")} <code style={{ wordBreak: "break-all" }}>{fullKey}</code></div>
          <div style={{ marginTop: 6 }}><Btn small kind="ghost" onClick={async () => { if (window.confirm("Make a new key? Your current lead script stops working until you copy the new script and run setup again.")) await onPatch({ ingestKey: randomKey() }); }}>{t("Make a new key")}</Btn></div>
        </details>}

        {onDismiss && <div style={{ marginTop: 10 }}><Btn kind="gold" onClick={async () => { await onPatch({ leadSetup: { done: true, at: new Date().toISOString() } }); onDismiss(true); }}>{t("I've connected it — done")}</Btn></div>}
      </React.Fragment>}
    </Card>
  );
}

// JTProconstruction's own workspace starts from its existing letterhead.
const JTPRO_DEFAULTS_FOR = (s) => (TENANT ? {} : { name: JTPRO_COMPANY.name, tag: JTPRO_COMPANY.tag, phone: JTPRO_COMPANY.phone, email: JTPRO_COMPANY.email, site: JTPRO_COMPANY.site, signer: JTPRO_COMPANY.signer, area: JTPRO_COMPANY.area, cities: JTPRO_COMPANY.cities });

/* ================= HELP & ADMIN PORTAL =================
   Contractors: a Help button (Support ID, call/email, "request help").
   JTProconstruction's owner: an Admin tab to see every company that
   signed up, fix their profile, manage their people and plan, and keep
   private support notes. Everything goes through /api/admin. */
const SUPPORT = { phone: (window.JTPQ_CONFIG && window.JTPQ_CONFIG.supportPhone) || JTPRO_COMPANY.phone, email: (window.JTPQ_CONFIG && window.JTPQ_CONFIG.supportEmail) || JTPRO_COMPANY.email };
const supportIdOf = (cid) => (cid ? String(cid).slice(1, 7).toUpperCase() : "");
async function adminCall(action, extra) {
  const idToken = await fbAuth.currentUser.getIdToken();
  const r = await fetch("/api/admin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(Object.assign({ idToken, action }, extra || {})) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || "That didn't go through. Try again.");
  return data;
}
const ago = (iso) => {
  if (!iso) return "";
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 60) return m <= 1 ? "just now" : m + " min ago";
  const h = Math.round(m / 60); if (h < 36) return h + " h ago";
  return Math.round(h / 24) + " days ago";
};

/* Contractors rate S-I-Quotespro. Reviews go to the owner, who publishes them on the website. */
function ReviewModal({ me, onClose, notify }) {
  const [rating, setRating] = useState(5);
  const [text, setText] = useState("");
  const [name, setName] = useState(((me && me.name) || "").split(" ")[0] + ((me && me.name || "").split(" ")[1] ? " " + (me.name.split(" ")[1][0] || "") + "." : ""));
  const [city, setCity] = useState("");
  const [showCompany, setShowCompany] = useState(true);
  const [consent, setConsent] = useState(true);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const send = async () => {
    setBusy(true);
    try { await adminCall("review", { rating, text, name, city, showCompany, consent }); setDone(true); try { localStorage.setItem("siq_reviewed_" + (TENANT || ""), "1"); } catch {} }
    catch (e) { notify(e.message); }
    setBusy(false);
  };
  return (
    <div onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(11,31,58,0.6)", zIndex: 60, display: "flex", alignItems: "center", justifyContent: "center", padding: 16, overflowY: "auto" }}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: "#fff", borderRadius: 14, padding: 22, width: "100%", maxWidth: 460, maxHeight: "92vh", overflowY: "auto" }}>
        <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: 25, fontWeight: 700, color: BRAND.navy }}>{done ? t("THANK YOU!") : "HOW IS " + PRODUCT.toUpperCase() + " WORKING FOR YOU?"}</div>
        {done ? (
          <>
            <p style={{ fontSize: 14, color: BRAND.sub, margin: "8px 0 16px" }}>{t("Your review was sent. It may appear on s-i-quotespro.com after a quick check. Thanks for helping other contractors decide.")}</p>
            <Btn onClick={onClose}>{t("Close")}</Btn>
          </>
        ) : (
          <>
            <div className="flex gap-1" style={{ margin: "12px 0 14px" }} role="radiogroup" aria-label={t("Rating")}>
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} aria-label={n + " stars"} onClick={() => setRating(n)} style={{ background: "none", border: "none", cursor: "pointer", fontSize: 38, lineHeight: 1, color: n <= rating ? BRAND.gold : BRAND.line, padding: 2 }}>★</button>
              ))}
            </div>
            <Field label={t("Your review")}><textarea style={Object.assign({}, inputStyle, { minHeight: 100 })} value={text} onChange={(e) => setText(e.target.value)} placeholder={t("What do you like? What has it helped with? What could be better?")} /></Field>
            <div className="grid grid-cols-2 gap-x-3">
              <Field label={t("Name to show")}><input style={inputStyle} value={name} onChange={(e) => setName(e.target.value)} /></Field>
              <Field label={t("City (optional)")}><input style={inputStyle} value={city} onChange={(e) => setCity(e.target.value)} placeholder={t("Katy, TX")} /></Field>
            </div>
            <label className="flex items-center gap-2" style={{ fontSize: 13.5, marginBottom: 8 }}><input type="checkbox" checked={showCompany} onChange={(e) => setShowCompany(e.target.checked)} /> {t("Show my company name (")}{COMPANY.name})</label>
            <label className="flex items-start gap-2" style={{ fontSize: 13.5, marginBottom: 14 }}><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} style={{ marginTop: 3 }} /> {PRODUCT} {t("may show this review, my name and city on its website.")}</label>
            <div className="flex gap-2"><Btn kind="gold" disabled={busy || text.trim().length < 10 || !consent} onClick={send}>{busy ? t("Sending…") : t("Send review")}</Btn><Btn kind="ghost" onClick={onClose}>{t("Not now")}</Btn></div>
            <p style={{ fontSize: 12, color: BRAND.sub, marginTop: 10 }}>{t("Honest reviews only, good or bad. We never edit what you write.")}</p>
          </>
        )}
      </div>
    </div>
  );
}

/* Admin: messages sent through the website contact form. */
function MessagesAdmin({ notify }) {
  const [list, setList] = useState(null);
  const [busy, setBusy] = useState("");
  const load = async () => { try { setList((await adminCall("messages")).messages); } catch (e) { setList([]); notify(e.message); } };
  useEffect(() => { load(); }, []);
  const mark = async (m, done) => { setBusy(m.id); try { await adminCall("resolveMessage", { id: m.id, done }); await load(); } catch (e) { notify(e.message); } setBusy(""); };
  if (!list) return null;
  const open = list.filter((m) => !m.done);
  return (
    <Card style={{ marginBottom: 16 }}>
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: 19, fontWeight: 700, color: BRAND.navy }}>{t("WEBSITE MESSAGES")} {open.length ? <span style={PILL("#FBF3DE", BRAND.amber)}>{open.length} {t("to answer")}</span> : null}</div>
        <div style={{ fontSize: 13, color: BRAND.sub }}>{t("From the contact form on s-i-quotespro.com")}</div>
      </div>
      {list.length === 0 && <p style={{ fontSize: 13.5, color: BRAND.sub, marginTop: 8 }}>{t("No messages yet.")}</p>}
      {list.map((m) => (
        <div key={m.id} style={{ borderTop: `1px solid ${BRAND.line}`, padding: "10px 0", opacity: m.done ? 0.55 : 1 }}>
          <div className="flex justify-between flex-wrap gap-2"><b>{m.name}{m.company ? ", " + m.company : ""}</b><span style={{ fontSize: 12.5, color: BRAND.sub }}>{fmtDay(m.at)}{m.topic ? " · " + m.topic : ""}</span></div>
          <div style={{ fontSize: 14.5, margin: "4px 0", whiteSpace: "pre-wrap" }}>{m.message}</div>
          <div style={{ fontSize: 12.5, color: BRAND.sub }}>{m.email}{m.phone ? " · " + m.phone : ""}</div>
          <div className="flex gap-2 flex-wrap mt-2">
            <a href={"mailto:" + m.email + "?subject=" + encodeURIComponent("Re: your message to S-I-Quotespro")} style={{ textDecoration: "none" }}><Btn small kind="gold">{t("Reply by email")}</Btn></a>
            {m.phone && <a href={"tel:" + String(m.phone).replace(/[^\d+]/g, "")} style={{ textDecoration: "none" }}><Btn small kind="ghost">{t("Call")}</Btn></a>}
            <Btn small kind="ghost" disabled={busy === m.id} onClick={() => mark(m, !m.done)}>{m.done ? t("Reopen") : t("Mark answered")}</Btn>
          </div>
        </div>
      ))}
    </Card>
  );
}

/* Admin: every review that came in, to publish on the website or hide for a stated reason. */
function ReviewsAdmin({ notify }) {
  const [list, setList] = useState(null);
  const [busy, setBusy] = useState("");
  const [hideFor, setHideFor] = useState("");
  const load = async () => { try { setList((await adminCall("reviews")).reviews); } catch (e) { setList([]); notify(e.message); } };
  useEffect(() => { load(); }, []);
  const act = async (id, status, reason) => { setBusy(id); try { await adminCall("moderateReview", { id, status, reason }); await load(); notify(status === "published" ? t("Published on the website") : t("Hidden")); } catch (e) { notify(e.message); } setBusy(""); setHideFor(""); };
  if (!list) return null;
  const pending = list.filter((r) => r.status === "pending").length;
  const pub = list.filter((r) => r.status === "published");
  const avg = pub.length ? (pub.reduce((n, r) => n + r.rating, 0) / pub.length).toFixed(1) : "—";
  return (
    <Card style={{ marginBottom: 16 }}>
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: 19, fontWeight: 700, color: BRAND.navy }}>{t("REVIEWS")} {pending ? <span style={PILL("#FBF3DE", BRAND.amber)}>{pending} {t("waiting")}</span> : null}</div>
        <div style={{ fontSize: 13, color: BRAND.sub }}>{t("On the website:")} {pub.length} {t("· average")} {avg}★</div>
      </div>
      {list.length === 0 && <p style={{ fontSize: 13.5, color: BRAND.sub, marginTop: 8 }}>{t("No reviews yet. Contractors can leave one from the Help button in the app; the app also asks owners after their 5th quote.")}</p>}
      {list.map((r) => (
        <div key={r.id} style={{ borderTop: `1px solid ${BRAND.line}`, padding: "10px 0", opacity: r.status === "hidden" ? 0.55 : 1 }}>
          <div className="flex justify-between flex-wrap gap-2">
            <div style={{ color: BRAND.gold, fontSize: 17, letterSpacing: 1 }}>{"★".repeat(r.rating)}<span style={{ color: BRAND.line }}>{"★".repeat(5 - r.rating)}</span></div>
            <span style={PILL(r.status === "published" ? "#D7EEDF" : r.status === "hidden" ? "#ECEEF1" : "#FBF3DE", r.status === "published" ? BRAND.green : r.status === "hidden" ? BRAND.sub : BRAND.amber)}>{r.status === "hidden" ? "Hidden · " + r.hiddenReason : r.status === "published" ? t("On website") : t("Waiting")}</span>
          </div>
          <div style={{ fontSize: 14.5, margin: "4px 0", whiteSpace: "pre-wrap" }}>"{r.text}"</div>
          <div style={{ fontSize: 12.5, color: BRAND.sub }}>{r.name}{r.company ? ", " + r.company : ""}{r.city ? " · " + r.city : ""} · {fmtDay(r.at)} · {r.email}</div>
          <div className="flex gap-2 flex-wrap mt-2">
            {r.status !== "published" && <Btn small kind="gold" disabled={!!busy} onClick={() => act(r.id, "published")}>{t("Publish on website")}</Btn>}
            {r.status !== "hidden" && (hideFor === r.id
              ? ["spam", "offensive", "private info", "not about S-I-Quotespro", "duplicate", "asked to remove"].map((why) => <Btn key={why} small kind="ghost" disabled={!!busy} onClick={() => act(r.id, "hidden", why)}>{why}</Btn>)
              : <Btn small kind="ghost" disabled={!!busy} onClick={() => setHideFor(r.id)}>{t("Hide…")}</Btn>)}
          </div>
        </div>
      ))}
      <p style={{ fontSize: 12, color: BRAND.sub, marginTop: 8 }}>{t("Publish every genuine review, including critical ones. US law (FTC rule on consumer reviews) doesn't allow hiding reviews just because they're negative; hide only for the reasons listed.")}</p>
    </Card>
  );
}

function HelpModal({ me, onClose, notify, onReview }) {
  const [msg, setMsg] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const sid = supportIdOf(TENANT);
  return (
    <div onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(11,31,58,0.55)", zIndex: 60, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: "#fff", borderRadius: 14, padding: 22, width: "100%", maxWidth: 440 }}>
        <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: 24, fontWeight: 700, color: BRAND.navy }}>{t("NEED A HAND?")}</div>
        <div style={{ background: BRAND.paper, borderRadius: 10, padding: "10px 12px", margin: "10px 0 14px", fontSize: 14 }}>{t("Your Support ID:")} <strong style={{ fontSize: 18, letterSpacing: "0.08em", color: BRAND.navy }}>{sid}</strong>
          <div style={{ fontSize: 12, color: BRAND.sub }}>{t("Read this to us when you call, so we can find your account fast.")}</div>
        </div>
        <div className="flex gap-2 flex-wrap mb-4">
          <a href={"tel:" + SUPPORT.phone.replace(/[^\d+]/g, "")} style={{ textDecoration: "none" }}><Btn kind="gold">{t("Call")} {SUPPORT.phone}</Btn></a>
          <a href={"mailto:" + SUPPORT.email + "?subject=" + encodeURIComponent("Help — Support ID " + sid)} style={{ textDecoration: "none" }}><Btn kind="ghost">{t("Email us")}</Btn></a>
          {onReview && <Btn kind="ghost" onClick={onReview}>{t("★ Leave a review")}</Btn>}
        </div>
        {sent ? (
          <p style={{ fontSize: 14, color: BRAND.green }}>{t("Got it — we've been notified and will get back to you shortly.")}</p>
        ) : (
          <>
            <Field label={t("Or send us a message")}><textarea style={Object.assign({}, inputStyle, { minHeight: 90 })} value={msg} onChange={(e) => setMsg(e.target.value)} placeholder={t("What's going on? e.g. my Thumbtack leads aren't showing up")} /></Field>
            <Field label={t("Best number to call you back (optional)")}><input style={inputStyle} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="(555) 555-5555" /></Field>
            <div className="flex gap-2">
              <Btn disabled={busy || msg.trim().length < 3} onClick={async () => {
                setBusy(true);
                try { await adminCall("help", { message: msg, phone }); setSent(true); }
                catch (e) { notify(e.message); }
                setBusy(false);
              }}>{busy ? t("Sending…") : t("Send")}</Btn>
              <Btn kind="ghost" onClick={onClose}>{t("Close")}</Btn>
            </div>
          </>
        )}
        {sent && <div className="mt-3"><Btn kind="ghost" onClick={onClose}>{t("Close")}</Btn></div>}
      </div>
    </div>
  );
}

const PILL = (bg, color) => ({ background: bg, color, padding: "2px 9px", borderRadius: 99, fontSize: 11.5, fontWeight: 700, whiteSpace: "nowrap" });
function planPill(c) {
  if (c.suspended) return <span style={PILL("#F9E5E3", BRAND.red)}>{t("On hold")}</span>;
  if (c.hasCard) {
    const st = c.billingStatus;
    if (st === "active") return <span style={PILL("#D7EEDF", BRAND.green)}>{t("Paying ·")} {PLAN_LABEL[c.plan] || c.plan}</span>;
    if (st === "trialing") return <span style={PILL("#E4EBF6", BRAND.navySoft)}>{t("Trial + card ·")} {PLAN_LABEL[c.plan] || c.plan}</span>;
    return <span style={PILL("#F9E5E3", BRAND.red)}>{BILL_STATUS[st] || st}</span>;
  }
  const left = Math.ceil((new Date(c.trialEnds).getTime() - Date.now()) / 864e5);
  if (c.trialQuotesUsed >= 7) return <span style={PILL("#F9E5E3", BRAND.red)}>{t("7 free quotes used · needs plan")}</span>;
  return left > 0 ? <span style={PILL("#FBF3DE", BRAND.amber)}>{t("Trial ·")} {c.trialQuotesUsed || 0}{t("/7 quotes ·")} {left}{t("d left")}</span> : <span style={PILL("#ECEEF1", BRAND.sub)}>{t("Trial ended")}</span>;
}

function SystemHealth({ notify }) {
  const [d, setD] = useState(null);
  const [busy, setBusy] = useState("");
  const [open, setOpen] = useState("");
  const [showFixed, setShowFixed] = useState(false);
  const load = async () => { try { setD(await adminCall("ops")); } catch (e) { setD({ error: e.message }); } };
  useEffect(() => { load(); const t = setInterval(() => { if (document.visibilityState === "visible") load(); }, 60e3); return () => clearInterval(t); }, []);
  const run = async () => { setBusy("run"); try { const r = await adminCall("runHealth"); setD((x) => Object.assign({}, x, { health: r.health })); notify(r.health.ok ? t("All checks passed") : t("Some checks are failing")); } catch (e) { notify(e.message); } setBusy(""); };
  const fix = async (fp) => { setBusy(fp); try { await adminCall("resolveError", { fp }); await load(); notify(t("Marked as fixed — you'll be alerted if it comes back")); } catch (e) { notify(e.message); } setBusy(""); };
  if (!d) return <Card style={{ marginBottom: 16 }}><p style={{ color: BRAND.sub }}>{t("Checking system health…")}</p></Card>;
  const h = d.health, errs = (d.errors || []);
  const openErrs = errs.filter((e) => !e.resolved);
  const shown = showFixed ? errs : openErrs;
  const tone = !h ? BRAND.sub : h.ok && !openErrs.length ? BRAND.green : !h.ok ? BRAND.red : BRAND.amber;
  const label = !h ? "No check has run yet" : !h.ok ? "Something is down" : openErrs.length ? openErrs.length + " open problem" + (openErrs.length > 1 ? "s" : "") : "All systems normal";
  return (
    <Card style={{ marginBottom: 16, borderColor: tone, borderWidth: 2 }}>
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <span style={{ width: 12, height: 12, borderRadius: 99, background: tone, display: "inline-block", boxShadow: `0 0 0 4px ${tone}22` }} />
          <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: 21, fontWeight: 700, color: BRAND.navy }}>{t("SYSTEM HEALTH ·")} {label.toUpperCase()}</div>
        </div>
        <div className="flex gap-2"><Btn small kind="ghost" disabled={!!busy} onClick={run}>{busy === "run" ? t("Checking…") : t("Run check now")}</Btn></div>
      </div>
      {d.error && <p style={{ color: BRAND.red, fontSize: 13, marginTop: 8 }}>{d.error}</p>}
      {h && <>
        <div style={{ fontSize: 12.5, color: BRAND.sub, margin: "6px 0 10px" }}>{t("Last checked")} {ago(h.at)}{h.failingSince ? " · failing since " + fmtDay(h.failingSince) : ""}{t(". Checks run every 30 minutes; you get a phone alert and email when something breaks or recovers.")}</div>
        <div className="grid gap-2" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))" }}>
          {(h.checks || []).map((c) => (
            <div key={c.name} style={{ border: `1px solid ${c.ok ? BRAND.line : BRAND.red}`, background: c.ok ? "#fff" : "#F9E5E3", borderRadius: 8, padding: "8px 10px" }}>
              <div style={{ fontWeight: 700, fontSize: 13.5, color: c.ok ? BRAND.ink : BRAND.red }}>{c.ok ? "✓" : "✕"} {c.name}</div>
              <div style={{ fontSize: 12, color: BRAND.sub }}>{c.detail || (c.ok ? "OK" : "")}{c.ok && c.ms ? " · " + c.ms + " ms" : ""}</div>
            </div>
          ))}
        </div>
      </>}
      <div className="flex items-center justify-between flex-wrap gap-2" style={{ marginTop: 14 }}>
        <div style={{ fontSize: 12, fontWeight: 700, color: BRAND.sub, letterSpacing: "0.06em" }}>{t("ERRORS SEEN BY USERS AND THE SERVER")}</div>
        {errs.length > openErrs.length && <button onClick={() => setShowFixed(!showFixed)} style={{ background: "none", border: "none", color: BRAND.navySoft, fontSize: 12.5, cursor: "pointer" }}>{showFixed ? t("Hide fixed") : "Show fixed (" + (errs.length - openErrs.length) + ")"}</button>}
      </div>
      {shown.length === 0 && <p style={{ fontSize: 13.5, color: BRAND.green, marginTop: 6 }}>{t("No open errors.")}</p>}
      {shown.map((e) => (
        <div key={e.fp} style={{ borderTop: `1px solid ${BRAND.line}`, padding: "9px 0", opacity: e.resolved ? 0.6 : 1 }}>
          <div className="flex items-start justify-between gap-2 flex-wrap">
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: BRAND.ink, wordBreak: "break-word" }}>{e.message}</div>
              <div style={{ fontSize: 12, color: BRAND.sub }}>{e.where} · {e.source} · {e.count}{t("× · last")} {ago(e.lastSeen)}{e.lastCompany ? " · company " + e.lastCompany : ""}</div>
            </div>
            <div className="flex gap-2">
              {e.stack && <Btn small kind="ghost" onClick={() => setOpen(open === e.fp ? "" : e.fp)}>{open === e.fp ? t("Hide details") : t("Details")}</Btn>}
              {!e.resolved && <Btn small kind="ghost" disabled={!!busy} onClick={() => fix(e.fp)}>{t("Mark fixed")}</Btn>}
            </div>
          </div>
          {open === e.fp && <pre style={{ fontSize: 11, background: BRAND.paper, padding: 10, borderRadius: 8, overflowX: "auto", whiteSpace: "pre-wrap", marginTop: 6 }}>{e.stack}{e.lastUrl ? "\n\nPage: " + e.lastUrl : ""}</pre>}
        </div>
      ))}
      <p style={{ fontSize: 12, color: BRAND.sub, marginTop: 10 }}>{t("To get these alerts on your phone, open the app on your phone and tap")} <b>{t("Turn on alerts")}</b>.</p>
    </Card>
  );
}

function ReferralMaker({ notify }) {
  const [name, setName] = useState("");
  const slug = name.toLowerCase().trim().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "").slice(0, 30);
  const link = "https://www.s-i-quotespro.com/?start&ref=" + (slug || "yourname");
  const text = `Hey! Know a contractor or handyman? Have them check out S-I-Quotespro, the app I'm backing. It turns Thumbtack and Angi leads and job photos into professional quotes in minutes. 14 days free, and with my link they get 25% off their first month:\n${link}`;
  const copy = async (t, msg) => { try { await navigator.clipboard.writeText(t); notify(msg); } catch { notify(t("Couldn't copy — select the text and copy it.")); } };
  return (
    <Card style={{ marginBottom: 16 }}>
      <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: 19, fontWeight: 700, color: BRAND.navy, marginBottom: 6 }}>{t("MAKE A REFERRAL LINK")}</div>
      <p style={{ fontSize: 13, color: BRAND.sub, marginBottom: 10 }}>{t("Type the name of the friend who'll share it. Contractors who sign up with their link get 25% off their first month, and the friend earns $25 after that company's first paid month. You'll see \"$25 reward due\" here.")}</p>
      <div className="flex gap-2 flex-wrap items-center">
        <input style={Object.assign({}, inputStyle, { maxWidth: 260 })} value={name} onChange={(e) => setName(e.target.value)} placeholder={t("Friend's name, e.g. Maria")} />
        <Btn small kind="gold" disabled={!slug} onClick={() => copy(link, "Link copied")}>{t("Copy link")}</Btn>
        <Btn small kind="ghost" disabled={!slug} onClick={() => copy(text, "Message copied — paste it in a text to " + name)}>{t("Copy text message")}</Btn>
      </div>
      <div style={{ fontSize: 13, color: BRAND.ink, marginTop: 8, wordBreak: "break-all" }}>{link}</div>
    </Card>
  );
}

function AdminView({ notify, openCid }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState("all");
  const [cid, setCid] = useState(openCid || "");
  const load = async () => { setErr(""); try { setData(await adminCall("overview")); } catch (e) { setErr(e.message); } };
  useEffect(() => { load(); }, []);
  if (cid) return <AdminCompany cid={cid} notify={notify} onBack={() => { setCid(""); load(); }} />;
  const rows = ((data && data.companies) || []).filter((c) => {
    const t = q.trim().toLowerCase();
    if (t && ![c.name, c.ownerName, c.ownerEmail, c.phone, c.supportId].join(" ").toLowerCase().includes(t)) return false;
    if (filter === "help") return c.openHelp > 0;
    if (filter === "paying") return c.billingStatus === "active";
    if (filter === "trial") return !c.hasCard || c.billingStatus === "trialing";
    if (filter === "setup") return !c.leadConnected;
    if (filter === "referred") return !!c.referredBy;
    if (filter === "reward") return c.rewardDue;
    return true;
  });
  const all = (data && data.companies) || [];
  const week = all.filter((c) => Date.now() - new Date(c.createdAt).getTime() < 7 * 864e5).length;
  const tiles = [["Companies", all.length], ["New this week", week], ["Paying", all.filter((c) => c.billingStatus === "active").length], ["Card on file (trial)", all.filter((c) => c.billingStatus === "trialing").length], ["Open help requests", all.reduce((n, c) => n + (c.openHelp || 0), 0)], ["Referral rewards due", all.filter((c) => c.rewardDue).length]];
  return (
    <div>
      <div className="flex items-center justify-between flex-wrap gap-2 mb-3">
        <h2 style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: 26, fontWeight: 700, color: BRAND.navy, letterSpacing: "0.03em" }}>{PRODUCT.toUpperCase()} {t("ADMIN")}</h2>
        <Btn kind="ghost" small onClick={load}>{t("Refresh")}</Btn>
      </div>
      {err && <Card style={{ borderColor: BRAND.red, color: BRAND.red, marginBottom: 12 }}>{err}</Card>}
      {!data && !err && <p style={{ color: BRAND.sub }}>{t("Loading every company…")}</p>}
      <SystemHealth notify={notify} />
      <MessagesAdmin notify={notify} />
      <ReviewsAdmin notify={notify} />
      {data && <>
        <ReferralMaker notify={notify} />
        <div className="grid gap-3 mb-4" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))" }}>
          {tiles.map(([l, n]) => <Card key={l} style={{ padding: 14 }}><div style={{ fontSize: 11.5, fontWeight: 700, color: BRAND.sub, letterSpacing: "0.06em", textTransform: "uppercase" }}>{l}</div><div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: 30, fontWeight: 700, color: l.startsWith("Open") && n ? BRAND.red : l.startsWith("Referral") && n ? BRAND.green : BRAND.navy }}>{n}</div></Card>)}
        </div>
        {data.testMode && <p style={{ fontSize: 12, color: BRAND.amber, marginBottom: 8 }}>{t("Stripe is in TEST MODE.")}</p>}
        <div className="flex gap-2 flex-wrap mb-3">
          <input style={Object.assign({}, inputStyle, { maxWidth: 340 })} value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("Search name, email, phone or Support ID")} />
          <select style={Object.assign({}, inputStyle, { maxWidth: 220 })} value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="all">{t("All companies")}</option><option value="help">{t("Needs help")}</option><option value="trial">{t("In trial")}</option><option value="paying">{t("Paying")}</option><option value="setup">{t("Lead inbox not connected")}</option><option value="referred">{t("Referred by a friend")}</option><option value="reward">{t("Referral reward due")}</option>
          </select>
        </div>
        {rows.length === 0 && <p style={{ color: BRAND.sub }}>{all.length ? t("No company matches that.") : t("No contractors have signed up yet. Share s-i-quotespro.com/?start")}</p>}
        <div className="grid gap-2">
          {rows.map((c) => (
            <button key={c.cid} onClick={() => setCid(c.cid)} style={{ textAlign: "left", background: "#fff", border: `1.5px solid ${c.openHelp ? BRAND.red : BRAND.line}`, borderRadius: 12, padding: "12px 14px", cursor: "pointer" }}>
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div style={{ fontWeight: 800, color: BRAND.ink, fontSize: 16 }}>{c.name} <span style={{ fontWeight: 600, color: BRAND.sub, fontSize: 12 }}>· ID {c.supportId}</span></div>
                <div className="flex gap-1 flex-wrap">{c.rewardDue && <span style={PILL("#D7EEDF", BRAND.green)}>{t("$25 reward due →")} {c.referredBy}</span>}{c.referredBy && !c.rewardDue && <span style={PILL("#E4EBF6", BRAND.navySoft)}>{t("Ref:")} {c.referredBy}{c.refRewardPaid ? t(" · paid") : ""}</span>}{c.openHelp > 0 && <span style={PILL("#F9E5E3", BRAND.red)}>{c.openHelp} {t("help request")}{c.openHelp > 1 ? "s" : ""}</span>}{planPill(c)}</div>
              </div>
              <div style={{ fontSize: 13, color: BRAND.sub, marginTop: 3 }}>{c.ownerName || t("Owner")} · {c.ownerEmail}{c.phone ? " · " + c.phone : ""}</div>
              <div style={{ fontSize: 12.5, color: BRAND.sub, marginTop: 2 }}>{t("Signed up")} {fmtDay(c.createdAt)} · {c.users} {t("user")}{c.users === 1 ? "" : "s"}{c.pendingUsers ? " (" + c.pendingUsers + " waiting)" : ""} · {c.quotes == null ? "?" : c.quotes} {t("quotes · Leads")} {c.leadConnected ? "connected" + (c.leadReplyMode ? " (" + c.leadReplyMode + ")" : "") : <b style={{ color: BRAND.amber }}>{t("not connected")}</b>}</div>
            </button>
          ))}
        </div>
      </>}
    </div>
  );
}

function AdminCompany({ cid, onBack, notify }) {
  const [d, setD] = useState(null);
  const [err, setErr] = useState("");
  const [prof, setProf] = useState(null);
  const [noteText, setNoteText] = useState("");
  const [busy, setBusy] = useState("");
  const load = async () => { setErr(""); try { const x = await adminCall("company", { cid }); setD(x); setProf(x.profile || {}); } catch (e) { setErr(e.message); } };
  useEffect(() => { load(); }, [cid]);
  const act = async (label, action, extra, okMsg) => {
    setBusy(label);
    try { const r = await adminCall(action, Object.assign({ cid }, extra)); notify(typeof okMsg === "function" ? okMsg(r) : okMsg || t("Done")); await load(); }
    catch (e) { notify(e.message); }
    setBusy("");
  };
  const H = ({ children }) => <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: 19, fontWeight: 700, color: BRAND.navy, marginBottom: 8, letterSpacing: "0.03em" }}>{children}</div>;
  if (err) return <div><Btn kind="ghost" small onClick={onBack}>{t("← All companies")}</Btn><Card style={{ marginTop: 12, color: BRAND.red }}>{err}</Card></div>;
  if (!d) return <div><Btn kind="ghost" small onClick={onBack}>{t("← All companies")}</Btn><p style={{ color: BRAND.sub, marginTop: 12 }}>{t("Loading…")}</p></div>;
  const s = d.summary, co = d.company;
  const openHelp = (d.help || []).filter((h) => !h.resolved);
  return (
    <div className="grid gap-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <Btn kind="ghost" small onClick={onBack}>{t("← All companies")}</Btn>
        <Btn kind="ghost" small onClick={load}>{t("Refresh")}</Btn>
      </div>
      <Card>
        <div className="flex items-start justify-between flex-wrap gap-2">
          <div>
            <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: 28, fontWeight: 700, color: BRAND.navy, lineHeight: 1 }}>{s.name}</div>
            <div style={{ fontSize: 13, color: BRAND.sub, marginTop: 4 }}>{t("Support ID")} <b style={{ color: BRAND.ink, letterSpacing: "0.06em" }}>{s.supportId}</b> {t("· signed up")} {fmtDay(s.createdAt)} ({ago(s.createdAt)})</div>
            <div style={{ fontSize: 14, marginTop: 6 }}>{s.ownerName} · <a href={"mailto:" + s.ownerEmail} style={{ color: BRAND.navySoft }}>{s.ownerEmail}</a>{s.phone && <> · <a href={"tel:" + s.phone.replace(/[^\d+]/g, "")} style={{ color: BRAND.navySoft }}>{s.phone}</a></>}</div>
          </div>
          <div>{planPill(s)}</div>
        </div>
        {co.suspended && <div style={{ marginTop: 10, background: "#F9E5E3", color: BRAND.red, borderRadius: 8, padding: "8px 10px", fontSize: 13 }}>{t("On hold")}{co.suspendReason ? ": " + co.suspendReason : ""}{t(". They see a \"contact support\" screen.")}</div>}
      </Card>

      {openHelp.length > 0 && <Card style={{ borderColor: BRAND.red }}>
        <H>{t("HELP REQUESTS")}</H>
        {openHelp.map((h) => (
          <div key={h.id} style={{ borderTop: `1px solid ${BRAND.line}`, padding: "10px 0" }}>
            <div style={{ fontSize: 13, color: BRAND.sub }}>{h.byName} ({h.role}) · {ago(h.at)}{h.phone && <> {t("· call back")} <a href={"tel:" + h.phone.replace(/[^\d+]/g, "")} style={{ color: BRAND.navySoft, fontWeight: 700 }}>{h.phone}</a></>}</div>
            <div style={{ fontSize: 14.5, margin: "4px 0 8px", whiteSpace: "pre-wrap" }}>{h.message}</div>
            <Btn small kind="ghost" disabled={!!busy} onClick={() => act("h" + h.id, "resolveHelp", { id: h.id }, "Marked as handled")}>{t("Mark handled")}</Btn>
          </div>
        ))}
      </Card>}

      <Card>
        <H>{t("ACCOUNT & PLAN")}</H>
        <div style={{ fontSize: 14, lineHeight: 1.8 }}>
          <div>{t("Plan:")} <b>{PLAN_LABEL[co.plan] || co.plan || t("trial")}</b> · {co.billingStatus ? BILL_STATUS[co.billingStatus] || co.billingStatus : t("no card yet")}</div>
          <div>{t("Trial")} {new Date(s.trialEnds).getTime() > Date.now() ? t("ends") : t("ended")}: <b>{fmtDay(s.trialEnds)}</b>{co.trialOverride ? t(" (extended)") : ""}</div>
          {co.currentPeriodEnd && co.billingStatus === "active" && <div>{co.cancelAtPeriodEnd ? t("Cancels") : t("Renews")}: {fmtDay(co.currentPeriodEnd)}</div>}
          {co.cardCheck && <div>{t("$1 card check:")} {co.cardCheck}</div>}
        </div>
        <div className="flex gap-2 flex-wrap mt-3">
          {[7, 14, 30].map((n) => <Btn key={n} small kind="ghost" disabled={!!busy} onClick={() => act("t" + n, "extendTrial", { days: n }, (r) => "Trial now ends " + fmtDay(r.trialEnds))}>+{n} {t("days trial")}</Btn>)}
          {d.stripeUrl && <a href={d.stripeUrl} target="_blank" rel="noopener" style={{ textDecoration: "none" }}><Btn small kind="ghost">{t("Open in Stripe ↗")}</Btn></a>}
          {co.suspended
            ? <Btn small kind="gold" disabled={!!busy} onClick={() => act("s", "suspend", { on: false }, "Hold lifted — they're back in")}>{t("Lift hold")}</Btn>
            : <Btn small kind="danger" disabled={!!busy} onClick={() => { const reason = window.prompt("Put " + s.name + " on hold? They'll be locked out and see 'contact support'.\n\nReason (only you see this):", ""); if (reason !== null) act("s", "suspend", { on: true, reason }, "Account on hold"); }}>{t("Put on hold")}</Btn>}
        </div>
      </Card>

      {co.referredBy && <Card style={{ borderColor: s.rewardDue ? BRAND.green : BRAND.line }}>
        <H>{t("REFERRAL")}</H>
        <div style={{ fontSize: 14, lineHeight: 1.8 }}>
          <div>{t("Referred by:")} <b>{co.referredBy}</b></div>
          <div>{t("25% off first month:")} {co.referralDiscountUsed ? t("applied at checkout") : t("not used yet (applies when they pick a plan)")}</div>
          <div>{t("$25 reward:")} {co.refRewardPaid ? <b style={{ color: BRAND.green }}>{t("paid")} {fmtDay(co.refRewardPaid)}</b> : s.rewardDue ? <b style={{ color: BRAND.green }}>{t("due now — they've paid their first month")}</b> : t("not due yet (due after their first paid month)")}</div>
        </div>
        <div className="mt-3">{co.refRewardPaid
          ? <Btn small kind="ghost" disabled={!!busy} onClick={() => act("rp", "refPaid", { on: false }, "Reward un-marked")}>{t("Undo \"paid\"")}</Btn>
          : <Btn small kind="gold" disabled={!!busy || !s.rewardDue} onClick={() => act("rp", "refPaid", { on: true }, "Reward marked paid")}>{t("I paid the $25 reward")}</Btn>}</div>
      </Card>}

      <Card>
        <H>{t("LEAD INBOX & SETUP")}</H>
        <div style={{ fontSize: 14, lineHeight: 1.8 }}>
          <div>{t("Thumbtack:")} {d.usesThumbtack === false ? t("doesn't use it") : d.leadSetup.done ? <b style={{ color: BRAND.green }}>{t("connected")}</b> : <b style={{ color: BRAND.amber }}>{t("not connected yet")}</b>}{d.leadReplyMode ? " · reply mode: " + d.leadReplyMode : ""}</div>
          <div>{t("Team code:")} <b>{d.teamCode || "—"}</b></div>
          <div>{t("Quotes:")} <b>{s.quotes == null ? "?" : s.quotes}</b>{d.quotes[0] ? " · last one " + ago(d.quotes[0].createdAt) : ""}</div>
        </div>
      </Card>

      <Card>
        <H>{t("COMPANY PROFILE")}</H>
        {[["name", "Company name"], ["phone", "Phone"], ["email", "Email"], ["site", "Website"], ["area", "Based in"], ["cities", "Cities served"], ["signer", "Signs quotes as"]].map(([k, l]) => (
          <Field key={k} label={l}><input style={inputStyle} value={(prof && prof[k]) || ""} onChange={(e) => setProf(Object.assign({}, prof, { [k]: e.target.value }))} /></Field>
        ))}
        <Btn disabled={!!busy} onClick={() => act("p", "saveProfile", { profile: prof }, "Profile saved")}>{busy === "p" ? t("Saving…") : t("Save profile")}</Btn>
      </Card>

      <Card>
        <H>{t("PEOPLE (")}{d.users.length})</H>
        {d.users.map((u) => (
          <div key={u.id} style={{ borderTop: `1px solid ${BRAND.line}`, padding: "10px 0" }} className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <div style={{ fontWeight: 700 }}>{u.name} {!u.active && <span style={PILL(u.declined ? "#F9E5E3" : "#FBF3DE", u.declined ? BRAND.red : BRAND.amber)}>{u.declined ? t("Turned off") : t("Waiting approval")}</span>}</div>
              <div style={{ fontSize: 12.5, color: BRAND.sub }}>{u.email} {t("· joined")} {fmtDay(u.createdAt)}</div>
            </div>
            <div className="flex gap-2 flex-wrap items-center">
              <select value={u.role} disabled={!!busy} onChange={(e) => act("r" + u.id, "setUser", { uid: u.id, role: e.target.value }, "Role changed")} style={Object.assign({}, inputStyle, { width: "auto", padding: "6px 8px", fontSize: 13 })}>
                {["owner", "assistant", "associate"].map((r) => <option key={r} value={r}>{ROLE_LABEL[r] || r}</option>)}
              </select>
              <Btn small kind={u.active ? "danger" : "gold"} disabled={!!busy} onClick={() => act("a" + u.id, "setUser", { uid: u.id, active: !u.active }, u.active ? "Turned off" : "Turned on")}>{u.active ? t("Turn off") : t("Turn on")}</Btn>
              <Btn small kind="ghost" disabled={!!busy} onClick={() => { if (window.confirm("Email " + u.email + " a link to reset their password?")) act("pw" + u.id, "resetPassword", { uid: u.id }, (r) => "Reset link sent to " + r.email); }}>{t("Reset password")}</Btn>
            </div>
          </div>
        ))}
      </Card>

      <Card>
        <H>{t("RECENT QUOTES")}</H>
        {d.quotes.length === 0 ? <p style={{ fontSize: 13.5, color: BRAND.sub }}>{t("No quotes yet.")}</p> : d.quotes.map((x) => (
          <div key={x.id} style={{ fontSize: 13.5, borderTop: `1px solid ${BRAND.line}`, padding: "7px 0" }} className="flex justify-between gap-2 flex-wrap">
            <span><b>{x.quoteNo}</b> · {x.clientName || "—"} · {x.jobTitle || ""}{x.fromInbox ? t(" · from lead") : ""}</span>
            <span style={{ color: BRAND.sub }}>{(STATUS[x.status] || {}).label || x.status} · {ago(x.createdAt)}</span>
          </div>
        ))}
        {d.activity.length > 0 && <>
          <div style={{ fontSize: 12, fontWeight: 700, color: BRAND.sub, margin: "14px 0 4px", letterSpacing: "0.06em" }}>{t("ACTIVITY")}</div>
          {d.activity.map((a, i) => <div key={i} style={{ fontSize: 12.5, color: BRAND.sub }}>{ago(a.at)} · {a.who} · {a.what} {a.detail}</div>)}
        </>}
      </Card>

      <Card>
        <H>{t("SUPPORT NOTES")} <span style={{ fontSize: 12, color: BRAND.sub, fontFamily: "'Barlow', sans-serif", fontWeight: 500 }}>{t("(only you see these)")}</span></H>
        <textarea style={Object.assign({}, inputStyle, { minHeight: 70 })} value={noteText} onChange={(e) => setNoteText(e.target.value)} placeholder={t("e.g. Called 10/9 — helped connect Thumbtack, wants Pro plan next month")} />
        <div className="mt-2"><Btn small disabled={!!busy || !noteText.trim()} onClick={async () => { await act("n", "note", { text: noteText }, "Note saved"); setNoteText(""); }}>{t("Add note")}</Btn></div>
        <div className="mt-3">
          {(d.notes || []).map((n) => <div key={n.id} style={{ borderTop: `1px solid ${BRAND.line}`, padding: "7px 0", fontSize: 13.5 }}><span style={{ color: BRAND.sub, fontSize: 12 }}>{fmtDay(n.at)} · {n.by}{n.kind === "action" ? t(" · action") : ""}</span><div style={{ whiteSpace: "pre-wrap", color: n.kind === "action" ? BRAND.sub : BRAND.ink }}>{n.text}</div></div>)}
          {(d.help || []).filter((h) => h.resolved).length > 0 && <div style={{ fontSize: 12, color: BRAND.sub, marginTop: 8 }}>{(d.help || []).filter((h) => h.resolved).length} {t("earlier help request(s) handled.")}</div>}
        </div>
      </Card>
    </div>
  );
}

/* ---------- billing (other companies only; JTProconstruction is never billed) ---------- */
async function billingCall(action, extra) {
  if (IS_PLAY_APP && !["status", "cancel"].includes(action)) throw new Error("Subscription purchase is unavailable in this app.");
  const idToken = await fbAuth.currentUser.getIdToken();
  const r = await fetch("/api/billing", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(Object.assign({ idToken, action }, extra || {})) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || "Billing didn't respond. Try again.");
  return data;
}
const fmtDay = (iso) => { try { return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }); } catch { return ""; } };
const PLAN_LABEL = { starter: "Starter", pro: "Pro", team: "Team", trial: "Free trial" };
const BILL_STATUS = { trialing: "Free trial", active: "Active", past_due: "Payment failed — update your card", canceled: "Canceled", unpaid: "Unpaid", incomplete: "Card not confirmed" };

function PlanPicker({ billing, onError }) {
  const [busy, setBusy] = useState("");
  const plans = (billing && billing.plans) || [];
  const trial = !!(billing && billing.trialAvailable);
  const holiday = billing && billing.holiday;
  const go = async (plan) => {
    setBusy(plan);
    try { const r = await billingCall("checkout", { plan }); window.location.href = r.url; }
    catch (e) { setBusy(""); onError && onError(e.message); }
  };
  return (
    <div>
      {holiday && <HolidayPromo />}
      <div className="grid gap-3" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))" }}>
        {plans.map((p) => (
          <div key={p.id} style={{ border: `2px solid ${p.id === "pro" ? BRAND.gold : BRAND.line}`, borderRadius: 12, padding: 16, background: "#fff", display: "flex", flexDirection: "column" }}>
            {p.id === "pro" && <div style={{ fontSize: 11, fontWeight: 700, color: BRAND.amber, letterSpacing: "0.08em", marginBottom: 4 }}>{t("MOST POPULAR")}</div>}
            <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: 22, fontWeight: 700, color: BRAND.navy }}>{PLAN_LABEL[p.id] || p.name}</div>
            {holiday
              ? <div>
                  <div style={{ fontSize: 26, fontWeight: 800, color: BRAND.green }}>${(p.price * (100 - holiday.pct) / 100).toFixed(2)}<span style={{ fontSize: 13, fontWeight: 500, color: BRAND.sub }}> {t("first month")}</span></div>
                  <div style={{ fontSize: 12.5, color: BRAND.sub }}>{t("then")} ${p.price}{t("/month")}</div>
                </div>
              : <div style={{ fontSize: 26, fontWeight: 800, color: BRAND.ink }}>${p.price}<span style={{ fontSize: 13, fontWeight: 500, color: BRAND.sub }}>{t("/month")}</span></div>}
            <div style={{ fontSize: 13, color: BRAND.sub, margin: "6px 0 12px", flex: 1 }}>{p.blurb}</div>
            <Btn kind={p.id === "pro" ? "gold" : "primary"} disabled={!!busy} onClick={() => go(p.id)}>{busy === p.id ? t("Opening…") : trial ? t("Start free trial") : "Choose " + (PLAN_LABEL[p.id] || "")}</Btn>
          </div>
        ))}
      </div>
      <p style={{ fontSize: 12.5, color: BRAND.sub, marginTop: 12, lineHeight: 1.5 }}>
        {trial
          ? <>{t("Nothing is charged today. To confirm your card we place a")} <strong>{t("$1 hold that's released right away")}</strong> {t("(it may show as pending for a few days, then disappears). Your plan starts when your free trial ends: in")} {billing.trialDaysLeft} {t("days or at your")} {billing.quoteLimit || 7}{t("th quote, whichever comes first. Cancel before then and you pay nothing.")}</>
          : <>{t("Your plan starts today and renews monthly. Cancel any time in Manage billing.")}</>}
        {billing && billing.referralDiscount ? <> <strong style={{ color: BRAND.green }}>{t("Your 25% referral discount is applied to your first paid month.")}</strong></> : null}
        {" "}{t("Secure checkout by Stripe.")}</p>
      {billing && billing.testMode && <p style={{ fontSize: 12, color: BRAND.amber, marginTop: 6 }}>{t("TEST MODE — use card 4242 4242 4242 4242, any future date, any CVC. No real money moves.")}</p>}
    </div>
  );
}

/* Holiday promo banner (shown only while the server says the promo is on). */
function HolidayPromo({ compact }) {
  return (
    <div className="siq-holiday" style={{ background: "linear-gradient(90deg,#B3261E,#0F6B3A)", color: "#fff", borderRadius: 12, padding: compact ? "8px 12px" : "12px 14px", marginBottom: compact ? 0 : 12, marginTop: compact ? 8 : 0, fontSize: compact ? 13 : 14.5, lineHeight: 1.4 }}>
      <strong>{t("🎄 HOLIDAY PROMO: 50% off your first month on any plan.")}</strong>{" "}
      {t("Starter is $24.50 for the first month, then $49/month. Applied automatically at checkout. Ends Dec 31.")}
      <style>{"@keyframes siqGlow{0%,100%{box-shadow:0 0 0 0 rgba(212,160,23,.0)}50%{box-shadow:0 0 0 4px rgba(212,160,23,.55)}}.siq-holiday{animation:siqGlow 2.4s ease-in-out infinite}@media (prefers-reduced-motion: reduce){.siq-holiday{animation:none}}"}</style>
    </div>
  );
}

/* Trial progress on the dashboard: quotes used, days left, a way to choose a plan. */
function TrialBanner({ billing, isOwner, onChoose }) {
  const used = billing.quotesUsed || 0, max = billing.quoteLimit || 7;
  const left = Math.max(0, max - used);
  const pct = Math.min(100, Math.round((used / max) * 100));
  const hot = left <= 1;
  return (
    <div style={{ background: hot ? "#FBF3DE" : "#fff", border: `1.5px solid ${hot ? BRAND.gold : BRAND.line}`, borderRadius: 12, padding: "12px 14px", marginBottom: 14 }} className="flex items-center justify-between flex-wrap gap-3">
      <div style={{ minWidth: 220, flex: 1 }}>
        <div style={{ fontWeight: 800, color: BRAND.navy, fontSize: 14.5 }}>{t("Free trial ·")} {used} of {max} {t("quotes used")}{billing.billingStatus !== "trialing" && billing.trialDaysLeft ? " · " + billing.trialDaysLeft + " day" + (billing.trialDaysLeft === 1 ? "" : "s") + " left" : ""}</div>
        <div style={{ height: 8, background: BRAND.paper, borderRadius: 99, marginTop: 7, overflow: "hidden" }}><div style={{ width: pct + "%", height: "100%", background: hot ? BRAND.amber : BRAND.gold }} /></div>
        <div style={{ fontSize: 12.5, color: BRAND.sub, marginTop: 5 }}>{left === 0 ? t("Your free quotes are used.") : left === 1 ? t("1 free quote left — choose a plan so you're never stopped mid-job.") : left + " free quotes left. Plans start at $49/month."}</div>
        {isOwner && billing.holiday && <HolidayPromo compact />}
      </div>
      {isOwner && (billing.billingStatus === "trialing"
        ? <span style={{ fontSize: 13, color: BRAND.green, fontWeight: 700 }}>{t("Card on file · your")} {PLAN_LABEL[billing.plan] || ""} {t("plan starts after quote")} {max}</span>
        : <Btn kind="gold" small onClick={onChoose}>{t("Choose a plan")}</Btn>)}
    </div>
  );
}

/* Plan chooser in a pop-up: from the trial banner, and the automatic heads-up at the 6th quote. */
function PlanModal({ billing, isOwner, lastQuote, notify, onClose }) {
  const max = billing.quoteLimit || 7;
  const hasCard = billing.billingStatus === "trialing";
  return (
    <div onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(11,31,58,0.6)", zIndex: 60, display: "flex", alignItems: "center", justifyContent: "center", padding: 16, overflowY: "auto" }}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: BRAND.paper, borderRadius: 14, padding: 22, width: "100%", maxWidth: 760, maxHeight: "92vh", overflowY: "auto" }}>
        <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: 26, fontWeight: 700, color: BRAND.navy, lineHeight: 1.05 }}>
          {lastQuote ? t("HEADS UP: 1 FREE QUOTE LEFT") : t("CHOOSE YOUR PLAN")}
        </div>
        <p style={{ fontSize: 14, color: BRAND.sub, margin: "8px 0 16px" }}>
          {lastQuote
            ? (hasCard
                ? `You've made ${billing.quotesUsed} of your ${max} free quotes. Your ${PLAN_LABEL[billing.plan] || ""} plan starts when you make your next quote — nothing to do, your card is on file.`
                : isOwner
                  ? `You've made ${billing.quotesUsed} of your ${max} free quotes. Your next quote is the last free one — after that, a plan keeps you quoting. Pick one now so you're never stopped mid-job.`
                  : `Your company has made ${billing.quotesUsed} of its ${max} free quotes. Let your company's owner know: after the next quote, they'll need to choose a plan to keep everyone quoting.`)
            : t("Pick the plan that fits your crew. You can switch or cancel any time.")}
        </p>
        {isOwner && !hasCard && <PlanPicker billing={billing} onError={notify} />}
        <div className="mt-4"><Btn kind="ghost" small onClick={onClose}>{lastQuote ? t("Got it") : t("Close")}</Btn></div>
      </div>
    </div>
  );
}

/* Full screen shown instead of the app when a plan is needed. */
function BillingGate({ billing, isOwner, onSignOut, notify, onBilling }) {
  if (IS_PLAY_APP) return <div className="min-h-screen flex items-center justify-center px-4" style={{ background: BRAND.navy }}><Card style={{ maxWidth: 440 }}>
    <h2 style={{ color: BRAND.navy, fontSize: 24, marginBottom: 12 }}>{t("ACCOUNT ACCESS")}</h2><p style={{ marginBottom: 14 }}>{t("Your company account is currently unavailable. Contact your company owner or support for help.")}</p>
    <a href={"mailto:" + SUPPORT.email}>{t("Email support")}</a><div className="mt-4"><Btn onClick={onSignOut}>{t("Sign out")}</Btn></div>
  </Card></div>;
  const limit = billing.access === "limit";
  const locked = billing.access === "locked" || limit;
  const [starting, setStarting] = useState(false);
  const startNow = async () => {
    setStarting(true);
    try { const b = await billingCall("startNow"); onBilling && onBilling(b); notify(b.access === "ok" ? t("Your plan is active. Thanks — keep quoting!") : t("The payment didn't go through. Update your card in Manage billing.")); }
    catch (e) { notify(e.message); }
    setStarting(false);
  };
  return (
    <div className="min-h-screen px-4 py-10" style={{ background: BRAND.navy }}>
      <div className="mx-auto" style={{ maxWidth: 760 }}>
        <div className="text-center mb-6">
          <h1 style={{ color: "#fff", fontFamily: "'Barlow Condensed', sans-serif", fontSize: 32, fontWeight: 700, letterSpacing: "0.06em", margin: 0 }}>{COMPANY.name.toUpperCase()}</h1>
          <div style={{ color: BRAND.goldBright, fontSize: 12, letterSpacing: "0.12em" }}>{PRODUCT.toUpperCase()}</div>
        </div>
        <div style={{ background: BRAND.paper, borderRadius: 14, padding: 24 }}>
          <h2 style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: 26, fontWeight: 700, color: BRAND.navy, marginBottom: 6 }}>
            {billing.access === "suspended" ? t("YOUR ACCOUNT IS ON HOLD") : !isOwner ? t("YOUR COMPANY'S PLAN NEEDS ATTENTION") : limit ? "YOU'VE USED YOUR " + (billing.quoteLimit || 7) + " FREE QUOTES" : locked ? (billing.hasCard ? t("YOUR PLAN IS NOT ACTIVE") : t("YOUR FREE TRIAL HAS ENDED")) : "START YOUR FREE TRIAL — " + billing.trialDaysLeft + " DAYS FREE"}
          </h2>
          {billing.access === "suspended" ? (
            <p style={{ fontSize: 14, color: BRAND.sub }}>{t("Your quotes are safe. Please contact")} {PRODUCT} {t("support at")} <a href={"tel:" + SUPPORT.phone.replace(/[^\d+]/g, "")} style={{ color: BRAND.navySoft, fontWeight: 700 }}>{SUPPORT.phone}</a> or <a href={"mailto:" + SUPPORT.email} style={{ color: BRAND.navySoft, fontWeight: 700 }}>{SUPPORT.email}</a> {t("— Support ID")} <b>{supportIdOf(TENANT)}</b>.</p>
          ) : !isOwner ? (
            <p style={{ fontSize: 14, color: BRAND.sub }}>{limit ? t("Your company has used its free quotes. ") : ""}{t("Your quotes are safe. Ask your company's owner to sign in and choose a plan — the app unlocks for everyone as soon as they do.")}</p>
          ) : limit && billing.hasCard && billing.billingStatus === "trialing" ? (
            <>
              <p style={{ fontSize: 14, color: BRAND.sub, marginBottom: 14 }}>{t("Nice work — that's")} {billing.quotesUsed} {t("quotes. Your free trial covers")} {billing.quoteLimit || 7}{t(", so your")} <strong>{PLAN_LABEL[billing.plan] || billing.plan}</strong> {t("plan starts now. Your card on file is charged today and then monthly. Your quotes and settings are all still here.")}</p>
              <div className="flex gap-2 flex-wrap"><Btn kind="gold" disabled={starting} onClick={startNow}>{starting ? t("Starting…") : "Start my " + (PLAN_LABEL[billing.plan] || "") + " plan now"}</Btn><ManageBillingBtn notify={notify} /></div>
              <p style={{ fontSize: 12.5, color: BRAND.sub, marginTop: 10 }}>{t("Want a different plan? Use Manage billing to switch first.")}</p>
            </>
          ) : limit ? (
            <>
              <p style={{ fontSize: 14, color: BRAND.sub, marginBottom: 14 }}>{t("Nice work — that's")} {billing.quotesUsed} {t("quotes. Your free trial covers")} {billing.quoteLimit || 7}{t(". Pick a plan to keep quoting; it starts today and you can cancel any time. Your quotes and settings are all still here.")}</p>
              <PlanPicker billing={billing} onError={notify} />
            </>
          ) : locked && billing.hasCard ? (
            <>
              <p style={{ fontSize: 14, color: BRAND.sub, marginBottom: 14 }}>{t("Status:")} <strong>{BILL_STATUS[billing.billingStatus] || billing.billingStatus || t("not active")}</strong>{t(". Your quotes are safe — update your card or pick a plan again to unlock.")}</p>
              <div className="flex gap-2 flex-wrap mb-5"><ManageBillingBtn notify={notify} /></div>
              <PlanPicker billing={billing} onError={notify} />
            </>
          ) : (
            <>
              <p style={{ fontSize: 14, color: BRAND.sub, marginBottom: 14 }}>{locked ? t("Pick a plan to keep using the app. Your quotes and settings are all still here.") : t("Pick the plan that fits your crew. You won't be charged until your trial ends, and you can switch or cancel any time.")}</p>
              <PlanPicker billing={billing} onError={notify} />
            </>
          )}
          <div className="mt-5"><Btn kind="ghost" small onClick={onSignOut}>{t("Sign out")}</Btn></div>
        </div>
      </div>
    </div>
  );
}

function ManageBillingBtn({ notify }) {
  const [busy, setBusy] = useState(false);
  return <Btn kind="ghost" disabled={busy} onClick={async () => {
    setBusy(true);
    try { const r = await billingCall("portal"); window.location.href = r.url; }
    catch (e) { setBusy(false); notify && notify(e.message); }
  }}>{busy ? t("Opening…") : t("Manage billing")}</Btn>;
}

/* Cancelling: ask why, offer something that fits, and keep "cancel" one clear tap away. */
const CANCEL_REASONS = [
  ["price", "It costs too much right now"],
  ["slow", "Work is slow / seasonal"],
  ["notusing", "I'm not using it enough"],
  ["feature", "It's missing something I need"],
  ["hard", "It's hard to use or set up"],
  ["switch", "I'm switching to another tool"],
  ["other", "Something else"],
];
const OFFER_TEXT = {
  extend14: { title: "2 extra weeks free", body: "Your next charge moves back 14 days. Keep every quote, lead and setting.", cta: t("Give me 2 weeks free") },
  off35: { title: "35% off your next month", body: "Stay on your plan and pay 35% less on your next bill.", cta: t("Take 35% off") },
  off50: { title: "50% off your next month", body: "Half price on your next bill while things pick up.", cta: t("Take 50% off") },
};
function CancelFlow({ billing, onBilling, onClose, notify }) {
  const [step, setStep] = useState("why");
  const [reason, setReason] = useState("");
  const [detail, setDetail] = useState("");
  const [busy, setBusy] = useState("");
  const [result, setResult] = useState(null);
  const used = billing.offersUsed || [];
  const primary = reason === "price" ? "off50" : (reason === "slow" || reason === "notusing") ? "extend14" : "off35";
  const order = [primary].concat(["off50", "extend14", "off35"].filter((o) => o !== primary)).filter((o) => !used.includes(o));
  const reasonLabel = (CANCEL_REASONS.find((r) => r[0] === reason) || [, ""])[1];
  const take = async (offer) => {
    setBusy(offer);
    try { const b = await billingCall("saveOffer", { offer, reason: reasonLabel }); onBilling(b); setResult({ saved: offer }); setStep("done"); }
    catch (e) { notify(e.message); }
    setBusy("");
  };
  const cancel = async () => {
    setBusy("cancel");
    try { const b = await billingCall("cancel", { reason: reasonLabel, detail }); onBilling(b); setResult({ cancelled: true, until: b.currentPeriodEnd || b.trialEnds }); setStep("done"); }
    catch (e) { notify(e.message); }
    setBusy("");
  };
  const box = { border: `2px solid ${BRAND.line}`, borderRadius: 12, padding: 14, background: "#fff" };
  return (
    <div onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(11,31,58,0.6)", zIndex: 60, display: "flex", alignItems: "center", justifyContent: "center", padding: 16, overflowY: "auto" }}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: BRAND.paper, borderRadius: 14, padding: 22, width: "100%", maxWidth: 560, maxHeight: "92vh", overflowY: "auto" }}>
        {step === "why" && <>
          <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: 26, fontWeight: 700, color: BRAND.navy }}>{t("BEFORE YOU GO")}</div>
          <p style={{ fontSize: 14, color: BRAND.sub, margin: "6px 0 14px" }}>{t("What's the main reason you want to cancel? It helps us make")} {PRODUCT} {t("better.")}</p>
          <div className="grid gap-2">
            {CANCEL_REASONS.map(([k, l]) => (
              <label key={k} style={Object.assign({}, box, { padding: "10px 12px", display: "flex", gap: 10, alignItems: "center", cursor: "pointer", borderColor: reason === k ? BRAND.gold : BRAND.line })}>
                <input type="radio" name="cancel-reason" checked={reason === k} onChange={() => setReason(k)} /> <span style={{ fontSize: 14.5 }}>{l}</span>
              </label>
            ))}
          </div>
          <Field label={t("Anything else? (optional)")}><textarea style={Object.assign({}, inputStyle, { minHeight: 60, marginTop: 10 })} value={detail} onChange={(e) => setDetail(e.target.value)} /></Field>
          <div className="flex gap-2 flex-wrap"><Btn disabled={!reason} onClick={() => setStep("offer")}>{t("Continue")}</Btn><Btn kind="ghost" onClick={onClose}>{t("Keep my plan")}</Btn></div>
        </>}

        {step === "offer" && <>
          <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: 26, fontWeight: 700, color: BRAND.navy }}>{t("WE'D LOVE TO KEEP YOU")}</div>
          <p style={{ fontSize: 14, color: BRAND.sub, margin: "6px 0 14px" }}>{reason === "feature" || reason === "hard" ? t("Tell us what's in the way. We can usually fix it or set it up for you on a quick call. Or take one of these:") : t("Here's something to make staying easier:")}</p>
          <div className="grid gap-2">
            {order.map((o, i) => (
              <div key={o} style={Object.assign({}, box, { borderColor: i === 0 ? BRAND.gold : BRAND.line })} className="flex items-center justify-between gap-3 flex-wrap">
                <div style={{ minWidth: 200, flex: 1 }}>
                  {i === 0 && <div style={{ fontSize: 11, fontWeight: 800, color: BRAND.amber, letterSpacing: "0.08em" }}>{t("BEST FOR YOU")}</div>}
                  <div style={{ fontWeight: 800, color: BRAND.navy, fontSize: 16 }}>{OFFER_TEXT[o].title}</div>
                  <div style={{ fontSize: 13, color: BRAND.sub }}>{OFFER_TEXT[o].body}</div>
                </div>
                <Btn kind={i === 0 ? "gold" : "primary"} small disabled={!!busy} onClick={() => take(o)}>{busy === o ? t("Applying…") : OFFER_TEXT[o].cta}</Btn>
              </div>
            ))}
            {(reason === "feature" || reason === "hard" || !order.length) && (
              <div style={box}>
                <div style={{ fontWeight: 800, color: BRAND.navy, fontSize: 16 }}>{t("Free help from a real person")}</div>
                <div style={{ fontSize: 13, color: BRAND.sub, marginBottom: 8 }}>{t("Call or text")} {SUPPORT.phone}{t(", or email")} {SUPPORT.email}{t(". We'll set it up with you.")}</div>
                <a href={"tel:" + SUPPORT.phone.replace(/[^\d+]/g, "")} style={{ textDecoration: "none" }}><Btn small kind="ghost">{t("Call")} {SUPPORT.phone}</Btn></a>
              </div>
            )}
          </div>
          <div style={{ borderTop: `1px solid ${BRAND.line}`, marginTop: 16, paddingTop: 14 }} className="flex gap-2 flex-wrap items-center">
            <Btn kind="danger" disabled={!!busy} onClick={cancel}>{busy === "cancel" ? t("Cancelling…") : t("No thanks, cancel my plan")}</Btn>
            <Btn kind="ghost" onClick={onClose}>{t("Keep my plan")}</Btn>
          </div>
          <p style={{ fontSize: 12, color: BRAND.sub, marginTop: 8 }}>{t("If you cancel, your plan stays active until the end of what you've paid for, and you can turn it back on any time before then.")}</p>
        </>}

        {step === "done" && result && <>
          <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: 26, fontWeight: 700, color: result.saved ? BRAND.green : BRAND.navy }}>{result.saved ? t("DONE — THANKS FOR STAYING!") : t("YOUR PLAN IS CANCELLED")}</div>
          <p style={{ fontSize: 14, color: BRAND.sub, margin: "8px 0 16px" }}>
            {result.saved ? OFFER_TEXT[result.saved].title + " is applied to your account. Nothing else changes." : "You can keep using " + PRODUCT + " until " + (result.until ? fmtDay(result.until) : "the end of your billing period") + ". Changed your mind? Turn it back on from Settings → Plan & billing."}
          </p>
          <Btn onClick={onClose}>{t("Close")}</Btn>
        </>}
      </div>
    </div>
  );
}

function NativePlanStatus({ billing, notify, onBilling }) {
  const [busy, setBusy] = useState(false);
  if (!billing || billing.exempt || !billing.enabled) return null;
  const cancel = async () => {
    if (!window.confirm("Cancel renewal of your current subscription? Access continues through the current paid period.")) return;
    setBusy(true);
    try { const next = await billingCall("cancel", { reason: "Cancelled in Android app" }); onBilling(next); notify(t("Subscription renewal cancelled.")); }
    catch (error) { notify(error.message || t("Cancellation could not be completed.")); }
    setBusy(false);
  };
  return <Card style={{ marginBottom: 14 }}><h3 style={{ color: BRAND.navy, fontSize: 20, marginBottom: 10 }}>{t("ACCOUNT PLAN")}</h3><p>{PLAN_LABEL[billing.plan] || t("Company account")} · {BILL_STATUS[billing.billingStatus] || billing.billingStatus || t("Active")}</p>
    {billing.hasCard && !billing.cancelAtPeriodEnd && <div className="mt-3"><Btn kind="ghost" disabled={busy} onClick={cancel}>{busy ? t("Cancelling…") : t("Cancel subscription renewal")}</Btn></div>}
    {billing.cancelAtPeriodEnd && <p className="mt-2">{t("Renewal cancelled.")}</p>}
  </Card>;
}

function BillingCard({ billing, notify, onBilling }) {
  if (IS_PLAY_APP) return <NativePlanStatus billing={billing} notify={notify} onBilling={onBilling} />;
  const [cancelOpen, setCancelOpen] = useState(false);
  const [resuming, setResuming] = useState(false);
  if (!billing || billing.exempt || !billing.enabled) return null;
  const card = { check: { ok: "Card confirmed ($1 hold released)", declined: "Card was declined on the $1 check — update it", needs_auth: "Your bank wants to confirm the card — update it", failed: "Card check didn't go through — update it" } };
  return (
    <Card>
      <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: 20, fontWeight: 700, color: BRAND.navy, marginBottom: 6 }}>{t("PLAN & BILLING")}</div>
      {billing.hasCard ? (
        <>
          <div style={{ fontSize: 14, lineHeight: 1.7 }}>
            <div>{t("Plan:")} <strong>{PLAN_LABEL[billing.plan] || billing.plan}</strong> · {BILL_STATUS[billing.billingStatus] || billing.billingStatus}</div>
            {billing.billingStatus === "trialing" && billing.trialEnds && <div>{t("Free until")} <strong>{fmtDay(billing.trialEnds)}</strong> {t("or your")} {billing.quoteLimit || 7}{t("th quote (")}{billing.quotesUsed || 0} {t("used so far), whichever comes first.")}</div>}
            {billing.billingStatus === "active" && billing.currentPeriodEnd && <div>{billing.cancelAtPeriodEnd ? t("Ends") : t("Renews")} on <strong>{fmtDay(billing.currentPeriodEnd)}</strong>.</div>}
            {billing.cancelAtPeriodEnd && billing.billingStatus === "trialing" && <div style={{ color: BRAND.amber }}>{t("Set to cancel — you won't be charged.")}</div>}
            {billing.cardCheck && <div style={{ color: billing.cardCheck === "ok" ? BRAND.green : BRAND.red, fontSize: 13 }}>{card.check[billing.cardCheck] || ""}</div>}
          </div>
          {billing.cancelAtPeriodEnd && <div style={{ background: "#FBF3DE", borderRadius: 8, padding: "10px 12px", fontSize: 13.5, marginTop: 8 }}>{t("Your plan is set to end on")} <b>{fmtDay(billing.currentPeriodEnd || billing.trialEnds)}</b>.
            <div className="mt-2"><Btn small kind="gold" disabled={resuming} onClick={async () => { setResuming(true); try { const b = await billingCall("resume"); onBilling && onBilling(b); notify(t("Welcome back — your plan will keep going.")); } catch (e) { notify(e.message); } setResuming(false); }}>{resuming ? t("Turning back on…") : t("Keep my plan")}</Btn></div>
          </div>}
          <div className="mt-3 flex gap-2 flex-wrap items-center"><ManageBillingBtn notify={notify} />
            {!billing.cancelAtPeriodEnd && ["trialing", "active", "past_due"].includes(billing.billingStatus) && <button onClick={() => setCancelOpen(true)} style={{ background: "none", border: "none", color: BRAND.sub, textDecoration: "underline", fontSize: 13, cursor: "pointer" }}>{t("Cancel plan")}</button>}
          </div>
          <p style={{ fontSize: 12, color: BRAND.sub, marginTop: 8 }}>{t("Change card, switch plan or see invoices.")}</p>
          {cancelOpen && <CancelFlow billing={billing} onBilling={(b) => onBilling && onBilling(b)} notify={notify} onClose={() => setCancelOpen(false)} />}
        </>
      ) : (
        <>
          <p style={{ fontSize: 13.5, color: BRAND.sub, marginBottom: 12 }}>{billing.access === "trial" ? `Free trial: ${billing.quotesUsed || 0} of ${billing.quoteLimit || 7} quotes used · ${billing.trialDaysLeft} days left.` : t("Your free trial has ended.")}</p>
          <PlanPicker billing={billing} onError={notify} />
        </>
      )}
      {billing.testMode && <p style={{ fontSize: 12, color: BRAND.amber, marginTop: 8 }}>{t("Billing is in TEST MODE.")}</p>}
    </Card>
  );
}

function SettingsView({ settings, onSave, quotes, billing, notify, onBilling }) {
  const [s, setS] = useState(settings);
  return (
    <div style={{ maxWidth: 560 }}>
      <h2 style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: 26, fontWeight: 700, color: BRAND.navy, letterSpacing: "0.03em", marginBottom: 14 }}>{t("COMPANY SETTINGS")}</h2>
      {TENANT && <BillingCard billing={billing} notify={notify} onBilling={onBilling} />}
      <CompanyProfileCard s={s} setS={setS} />
      {TENANT && <ThumbtackSetup settings={s} quotes={quotes} onPatch={async (p) => { await mergeSettings(p); setS((x) => Object.assign({}, x, p)); }} />}
      <Card>
        <Field label={t("Default labor rate ($/hr per crew member)")}><input style={inputStyle} type="number" value={s.laborRate} onChange={(e) => setS(Object.assign({}, s, { laborRate: Number(e.target.value) }))} /></Field>
        <Field label={t("Default overhead %")} hint={t("Applied on top of labor + materials before profit.")}><input style={inputStyle} type="number" value={s.overheadPct} onChange={(e) => setS(Object.assign({}, s, { overheadPct: Number(e.target.value) }))} /></Field>
        <Field label={t("Default profit margin %")}><input style={inputStyle} type="number" value={s.targetMargin} onChange={(e) => setS(Object.assign({}, s, { targetMargin: Number(e.target.value) }))} /></Field>
        <Field label={t("Minimum profit margin %")} hint={t("'Price to win' never goes below this, even to beat the market. Default 15%.")}><input style={inputStyle} type="number" value={s.minMargin != null ? s.minMargin : 15} onChange={(e) => setS(Object.assign({}, s, { minMargin: Number(e.target.value) }))} /></Field>
        {!TENANT && <div style={{ background: BRAND.paper, borderRadius: 8, padding: 12, marginBottom: 16 }}>
          <label style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer" }}>
            <input type="checkbox" style={{ width: 18, height: 18 }} checked={!!s.requireTeamCode} onChange={(e) => setS(Object.assign({}, s, { requireTeamCode: e.target.checked }))} />
            <span style={{ fontWeight: 700, fontSize: 14 }}>{t("Require a team code to create an account")}</span>
          </label>
          <div style={{ fontSize: 12, color: BRAND.sub, marginTop: 6 }}>
            {s.requireTeamCode
              ? t("ON — new associates must enter the code below. Recommended once you go live.")
              : t("OFF — anyone who opens the app can create an account. Fine while you're testing; turn this on before you deploy.")}
          </div>
        </div>}
        <Field label={t("Team code")} hint={TENANT ? "Give this to your team: they choose 'New team member' on the sign-in screen and type it in. You approve each one. Change it any time to stop new sign-ups." : "Used only when the setting above is ON. Change it any time to lock out unwanted signups."}>
          <input style={inputStyle} value={s.teamCode} onChange={(e) => setS(Object.assign({}, s, { teamCode: e.target.value.toUpperCase() }))} />
        </Field>
        <Field label={t("Owner recovery key")} hint={t("Set this now and write it down somewhere safe. If you ever forget your PIN, this is how you get back in without erasing your quotes. Keep it private — do not give it to associates.")}>
          <input style={inputStyle} value={s.recoveryKey || ""} onChange={(e) => setS(Object.assign({}, s, { recoveryKey: e.target.value.toUpperCase() }))} placeholder={t("e.g. JTPRO-RECOVER-9142")} />
        </Field>
        <Btn kind="gold" onClick={() => onSave(s)}>{t("Save settings")}</Btn>
      </Card>
      <Card style={{ marginTop: 14, background: "#FBF3DE", border: "none" }}>
        <div style={{ fontSize: 13, color: BRAND.ink }}>
          <strong>{t("Control & security in place:")}</strong> {t("PIN sign-in with a team code required to register · drafts autosave to your view the moment an associate starts typing · quotes carry a DRAFT · NOT APPROVED watermark and cannot be printed or saved as PDF until you approve them · no one can delete a quote · every sign-in, draft, edit, preview, and print is recorded in the activity log · internal cost/profit figures never appear on client documents.")}</div>
      </Card>
    </div>
  );
}

/* ================= CLIENT-FACING PREVIEW ================= */
/* ================= RECEIPTS =================
   When a job is won, the contractor records each payment the client makes
   (deposit, progress, final). Every payment gets a numbered receipt they
   can download, print or send, and all receipts export to CSV for taxes. */
const PAY_METHODS = ["Cash", "Check", "Zelle", "Card", "Cash App", "Venmo", "Bank transfer", "Other"];
const paymentsOf = (q) => (q && Array.isArray(q.payments) ? q.payments : []);
const paidOf = (q) => paymentsOf(q).reduce((n, p) => n + (Number(p.amount) || 0), 0);
const todayISO = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const fmtDay2 = (ymd) => { try { return new Date(ymd + "T12:00:00").toLocaleDateString(LANG === "es" ? "es-US" : "en-US", { month: "short", day: "numeric", year: "numeric" }); } catch { return ymd; } };

function ReceiptModal({ quote: liveQuote, settings, me, onSave: saveQuote, onClose, notify }) {
  /* Show what was just saved right away, even before the database echoes it back. */
  const [saved, setSaved] = useState(null);
  const quote = saved && String(saved.updatedAt || "") >= String(liveQuote.updatedAt || "") ? saved : liveQuote;
  const t = docT(quote && quote.lang);
  const onSave = async (next) => { setSaved(next); await saveQuote(next); };
  const contract = wonValue(quote, settings);
  const paid = paidOf(quote);
  const balance = Math.max(0, Math.round((contract - paid) * 100) / 100);
  const [amount, setAmount] = useState(String(balance || ""));
  const [method, setMethod] = useState("Zelle");
  const [date, setDate] = useState(todayISO());
  const [ref, setRef] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState("");
  const [showId, setShowId] = useState(paymentsOf(quote).length ? paymentsOf(quote)[paymentsOf(quote).length - 1].id : "");
  const [err, setErr] = useState("");
  const pays = paymentsOf(quote);
  const shown = pays.find((p) => p.id === showId);

  /* ---- INVOICES (Ledger) ----
     An invoice asks for part or all of what is still owed. It is paid when the
     payments recorded on this job add up to everything invoiced so far. */
  const [mode, setMode] = useState("pay");
  const invs = Array.isArray(quote.invoices) ? quote.invoices : [];
  const [invId, setInvId] = useState(invs.length ? invs[invs.length - 1].id : "");
  const lsGet = (k, d) => { try { return window.localStorage.getItem(k) || d; } catch (e) { return d; } };
  const [iAmt, setIAmt] = useState(String(balance || ""));
  const [iTerms, setITerms] = useState("7");
  const [iLink, setILink] = useState(lsGet("siq:payLink", ""));
  const [iHow, setIHow] = useState(lsGet("siq:payHow", "Zelle, check, cash or card. Call us if you need another way to pay."));
  const [iNote, setINote] = useState("");
  const addDays = (iso, n) => { const d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
  const invShown = invs.find((v) => v.id === invId);
  const invStatus = (v) => {
    const upto = invs.slice(0, invs.findIndex((x) => x.id === v.id) + 1).reduce((n, x) => n + (Number(x.amount) || 0), 0);
    if (paid + 0.009 >= upto) return "paid";
    return v.due && v.due < todayISO() ? "overdue" : "open";
  };
  const createInvoice = async () => {
    const amt = Math.round((parseFloat(String(iAmt).replace(/[^0-9.]/g, "")) || 0) * 100) / 100;
    if (!(amt > 0)) return setErr(t("Enter the amount to invoice."));
    if (iLink.trim() && !/^https?:\/\//i.test(iLink.trim())) return setErr(t("The payment link should start with https://"));
    setErr(""); setBusy("inv");
    const n = invs.length + 1, issued = todayISO(), days = parseInt(iTerms, 10) || 0;
    const v = { id: uid(), no: "INV-" + quote.quoteNo + (n > 1 ? "-" + n : ""), amount: amt, issued, due: addDays(issued, days), terms: days, payLink: iLink.trim(), how: iHow.trim(), note: iNote.trim(), by: me ? me.name : "", at: new Date().toISOString() };
    const next = Object.assign({}, quote, { invoices: invs.concat([v]), updatedAt: v.at, history: (quote.history || []).concat([{ at: v.at, by: v.by, action: "Invoice " + v.no + " created for " + money(amt) }]) });
    try { await onSave(next); try { window.localStorage.setItem("siq:payLink", v.payLink); window.localStorage.setItem("siq:payHow", v.how); } catch (e) {} setInvId(v.id); notify(t("Invoice ") + v.no + t(" created")); }
    catch (e) { setErr(t("Couldn't save the invoice. Try again.")); }
    setBusy("");
  };
  const removeInv = async (v) => {
    if (!window.confirm("Delete invoice " + v.no + "? Only do this if it was made by mistake.")) return;
    const next = Object.assign({}, quote, { updatedAt: new Date().toISOString(), invoices: invs.filter((x) => x.id !== v.id), history: (quote.history || []).concat([{ at: new Date().toISOString(), by: me ? me.name : "", action: "Deleted invoice " + v.no }]) });
    await onSave(next); if (invId === v.id) setInvId("");
  };
  const invText = (v) => {
    const first = (quote.clientName || "").split(" ")[0];
    return "Hi" + (first ? " " + first : "") + ", here is invoice " + v.no + " from " + COMPANY.name + " for " + money(v.amount) + ", due " + fmtDay2(v.due) + "." + (v.payLink ? " You can pay online here: " + v.payLink : "") + " Thank you, " + (COMPANY.signer || COMPANY.name);
  };
  const logInvSent = async (v, how) => {
    const at = new Date().toISOString();
    try { await onSave(Object.assign({}, quote, { updatedAt: at, history: (quote.history || []).concat([{ at, by: me ? me.name : "", action: "Invoice " + v.no + " sent by " + how }]) })); } catch (e) {}
  };

  const record = async () => {
    const amt = Math.round((parseFloat(String(amount).replace(/[^0-9.]/g, "")) || 0) * 100) / 100;
    if (!(amt > 0)) return setErr(t("Enter the amount the client paid."));
    setErr(""); setBusy("save");
    const n = pays.length + 1;
    const pay = { id: uid(), receiptNo: "R-" + quote.quoteNo + (n > 1 ? "-" + n : ""), amount: amt, method, ref: ref.trim(), date, note: note.trim(), by: me ? me.name : "", at: new Date().toISOString() };
    const next = Object.assign({}, quote, {
      payments: pays.concat([pay]), updatedAt: new Date().toISOString(),
      history: (quote.history || []).concat([{ at: pay.at, by: pay.by, action: "Payment received " + money(amt) + " (" + method + ") — receipt " + pay.receiptNo }]),
    });
    try { await onSave(next); logActivity(pay.by, "Recorded payment " + money(amt) + " · receipt " + pay.receiptNo, quote.quoteNo); setShowId(pay.id); notify(t("Receipt ") + pay.receiptNo + t(" created")); }
    catch (e) { setErr(t("Couldn't save the payment. Try again.")); }
    setBusy("");
  };
  const removePay = async (p) => {
    if (!window.confirm("Delete receipt " + p.receiptNo + " for " + money(p.amount) + "? Only do this if it was entered by mistake.")) return;
    const next = Object.assign({}, quote, { updatedAt: new Date().toISOString(), payments: pays.filter((x) => x.id !== p.id), history: (quote.history || []).concat([{ at: new Date().toISOString(), by: me ? me.name : "", action: "Deleted receipt " + p.receiptNo }]) });
    await onSave(next); if (showId === p.id) setShowId("");
  };

  const fileName = mode === "inv"
    ? (invShown ? (invShown.no + " " + (quote.clientName || "Client") + " - " + COMPANY.name + " Invoice").replace(/[^\w .\-]+/g, "").trim() + ".pdf" : "")
    : (shown ? (shown.receiptNo + " " + (quote.clientName || "Client") + " - " + COMPANY.name + " Receipt").replace(/[^\w .\-]+/g, "").trim() + ".pdf" : "");
  const makePdf = async () => {
    const lib = await loadHtml2pdf();
    const el = document.getElementById(mode === "inv" ? "invoice-doc" : "receipt-doc");
    const sx = window.scrollX, sy = window.scrollY; window.scrollTo(0, 0);
    try {
      return await lib().set({ margin: [8, 8, 8, 8], filename: fileName, image: { type: "jpeg", quality: 0.95 }, html2canvas: { scale: 2, useCORS: true, backgroundColor: "#ffffff", scrollX: 0, scrollY: 0 }, jsPDF: { unit: "mm", format: "letter", orientation: "portrait" } }).from(await nativePdfDocument(el)).outputPdf("blob");
    } finally { window.scrollTo(sx, sy); }
  };
  const download = async () => {
    setBusy("pdf");
    try { const blob = await makePdf(); const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = fileName; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
    catch (e) { setErr(t("Couldn't make the PDF. Use Print instead.")); }
    setBusy("");
  };
  const canShare = typeof navigator !== "undefined" && !!navigator.share && !!navigator.canShare;
  const share = async () => {
    setBusy("share");
    try {
      const file = new File([await makePdf()], fileName, { type: "application/pdf" });
      if (!navigator.canShare({ files: [file] })) throw new Error("This device can't share files — use Download PDF.");
      const first = (quote.clientName || "").split(" ")[0];
      await navigator.share({ files: [file], title: fileName, text: mode === "inv" ? invText(invShown) : "Hi" + (first ? " " + first : "") + ", thank you for your payment. Here is your receipt from " + COMPANY.name + " (" + shown.receiptNo + "). — " + (COMPANY.signer || COMPANY.name) });
      if (mode === "inv") logInvSent(invShown, "share");
    } catch (e) { if (e && e.name !== "AbortError") setErr(e.message || t("Couldn't share.")); }
    setBusy("");
  };
  const paidThrough = shown ? pays.slice(0, pays.findIndex((p) => p.id === shown.id) + 1).reduce((n, p) => n + (Number(p.amount) || 0), 0) : 0;
  const lbl = { fontSize: 11, fontWeight: 700, letterSpacing: "0.1em", color: BRAND.gold };
  const phoneDigits = String(quote.clientPhone || "").replace(/[^\d+]/g, "");
  const firstName = (quote.clientName || "").trim().split(/\s+/)[0];
  const saveQ = async (patch, action, okMsg) => {
    const at = new Date().toISOString();
    const next = Object.assign({}, quote, patch, { updatedAt: at, history: (quote.history || []).concat(action ? [{ at, by: me ? me.name : "", action }] : []) });
    try { await onSave(next); if (okMsg) notify(okMsg); return true; } catch (e) { setErr(t("Couldn't save. Try again.")); return false; }
  };

  /* ---- SCHEDULE ---- */
  const sch0 = quote.schedule || {};
  const [sStart, setSStart] = useState(sch0.start || "");
  const [sEnd, setSEnd] = useState(sch0.end || "");
  const [sCrew, setSCrew] = useState(sch0.crew || "");
  const [sNote, setSNote] = useState(sch0.notes || "");
  const saveSchedule = async () => {
    if (!sStart) return setErr(t("Pick the start date."));
    if (sEnd && sEnd < sStart) return setErr(t("The end date is before the start date."));
    setErr(""); setBusy("sch");
    await saveQ({ schedule: { start: sStart, end: sEnd, crew: sCrew.trim(), notes: sNote.trim(), setBy: me ? me.name : "" } }, "Scheduled start " + fmtDay2(sStart) + (sEnd ? " to " + fmtDay2(sEnd) : ""), "Job scheduled");
    setBusy("");
  };
  const clearSchedule = async () => { if (!window.confirm("Remove this job from the schedule?")) return; setSStart(""); setSEnd(""); setSCrew(""); setSNote(""); await saveQ({ schedule: null }, "Schedule removed", "Removed from schedule"); };
  const schText = () => "Hi" + (firstName ? " " + firstName : "") + ", this is " + (COMPANY.signer || COMPANY.name) + " with " + COMPANY.name + ". We have you scheduled to start " + fmtDay2(sch0.start) + (sch0.end && sch0.end !== sch0.start ? " and finish around " + fmtDay2(sch0.end) : "") + (quote.jobTitle ? " for " + quote.jobTitle : "") + ". Please let me know if that date doesn't work. Thank you!";
  const icsFile = () => {
    const d = (ymd, plus) => { const x = new Date(ymd + "T12:00:00"); x.setDate(x.getDate() + plus); return x.toISOString().slice(0, 10).replace(/-/g, ""); };
    const esc = (t) => String(t || "").replace(/[\\,;]/g, (m) => "\\" + m).replace(/\n/g, "\\n");
    const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//S-I-Quotespro//EN", "BEGIN:VEVENT", "UID:" + quote.id + "@s-i-quotespro.com", "DTSTAMP:" + new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z",
      "DTSTART;VALUE=DATE:" + d(sch0.start, 0), "DTEND;VALUE=DATE:" + d(sch0.end || sch0.start, 1),
      "SUMMARY:" + esc((quote.jobTitle || "Job") + " — " + (quote.clientName || "")), "LOCATION:" + esc(quote.clientAddress || ""),
      "DESCRIPTION:" + esc([sch0.crew ? "Crew: " + sch0.crew : "", sch0.notes || "", quote.clientPhone ? "Client phone: " + quote.clientPhone : ""].filter(Boolean).join("\n")), "END:VEVENT", "END:VCALENDAR"];
    const blob = new Blob([lines.join("\r\n")], { type: "text/calendar" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "Job " + (quote.quoteNo || "") + ".ics"; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };

  /* ---- CHANGE ORDERS ---- */
  const cos = Array.isArray(quote.changeOrders) ? quote.changeOrders : [];
  const [cDesc, setCDesc] = useState("");
  const [cAmt, setCAmt] = useState("");
  const addCO = async () => {
    const amt = Math.round((parseFloat(String(cAmt).replace(/[^0-9.\-]/g, "")) || 0) * 100) / 100;
    if (cDesc.trim().length < 3) return setErr(t("Describe the change in a few words."));
    if (!amt) return setErr(t("Enter the amount (use a minus for a credit)."));
    setErr(""); setBusy("co");
    const n = cos.length + 1;
    const c = { id: uid(), no: "CO-" + quote.quoteNo + "-" + n, desc: cDesc.trim(), amount: amt, status: "pending", at: new Date().toISOString(), by: me ? me.name : "" };
    if (await saveQ({ changeOrders: cos.concat([c]) }, "Change order " + c.no + " created (" + money(amt) + ")", "Change order " + c.no + " created")) { setCDesc(""); setCAmt(""); }
    setBusy("");
  };
  const setCO = async (c, status) => {
    const at = new Date().toISOString();
    await saveQ({ changeOrders: cos.map((x) => x.id === c.id ? Object.assign({}, x, { status, decidedAt: at, decidedBy: me ? me.name : "" }) : x) }, "Change order " + c.no + " " + status, status === "approved" ? c.no + " approved — job total updated" : c.no + " " + status);
  };
  const delCO = async (c) => { if (!window.confirm("Delete change order " + c.no + "?")) return; await saveQ({ changeOrders: cos.filter((x) => x.id !== c.id) }, "Deleted change order " + c.no); };
  const coText = (c) => "Hi" + (firstName ? " " + firstName : "") + ", this is " + (COMPANY.signer || COMPANY.name) + " with " + COMPANY.name + ". Change order " + c.no + (quote.jobTitle ? " for " + quote.jobTitle : "") + ": " + c.desc + ". " + (c.amount < 0 ? "Credit of " + money(-c.amount) : "Additional cost of " + money(c.amount)) + ", making your new job total " + money(contract - (c.status === "approved" ? c.amount : 0) + c.amount) + ". Please reply YES to approve. Thank you!";
  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(11,31,58,0.75)", zIndex: 55, overflowY: "auto", padding: "24px 12px" }} onClick={onClose}>
      <div style={{ maxWidth: 720, margin: "0 auto" }} onClick={(e) => e.stopPropagation()}>
        <div style={{ background: "#fff", borderRadius: 12, padding: 18, marginBottom: 12 }}>
          <div className="flex justify-between items-center flex-wrap gap-2">
            <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: 22, fontWeight: 700, color: BRAND.navy }}>{t("JOB ·")} {quote.quoteNo} · {quote.clientName}</div>
            <Btn small kind="ghost" onClick={onClose}>{t("Close")}</Btn>
          </div>
          <div className="flex gap-2 mb-2">
            <Btn small kind={mode === "pay" ? "gold" : "ghost"} onClick={() => { setMode("pay"); setErr(""); }}>{t("Payments & receipts")}</Btn>
            <Btn small kind={mode === "inv" ? "gold" : "ghost"} onClick={() => { setMode("inv"); setErr(""); }}>{t("Invoices")}{invs.length ? " (" + invs.length + ")" : ""}</Btn>
            <Btn small kind={mode === "sch" ? "gold" : "ghost"} onClick={() => { setMode("sch"); setErr(""); }}>{t("Schedule")}</Btn>
            <Btn small kind={mode === "co" ? "gold" : "ghost"} onClick={() => { setMode("co"); setErr(""); }}>{t("Change orders")}{cos.length ? " (" + cos.length + ")" : ""}</Btn>
          </div>
          <div style={{ fontSize: 14, margin: "6px 0 10px" }}>{t("Job total")} <b>{money(contract)}</b> {t("· paid")} <b style={{ color: BRAND.green }}>{money(paid)}</b> {t("· balance")} <b style={{ color: balance > 0 ? BRAND.amber : BRAND.green }}>{money(balance)}</b></div>
          {mode === "pay" && pays.length > 0 && <div style={{ marginBottom: 12 }}>
            {pays.map((p) => (
              <div key={p.id} className="flex justify-between items-center gap-2 flex-wrap" style={{ borderTop: `1px solid ${BRAND.line}`, padding: "7px 0", fontSize: 13.5 }}>
                <span><b>{p.receiptNo}</b> · {fmtDay2(p.date)} · {p.method}{p.ref ? " #" + p.ref : ""} · <b>{money(p.amount)}</b></span>
                <span className="flex gap-2"><Btn small kind={showId === p.id ? "gold" : "ghost"} onClick={() => setShowId(p.id)}>{t("View receipt")}</Btn><Btn small kind="danger" onClick={() => removePay(p)}>{t("Delete")}</Btn></span>
              </div>
            ))}
          </div>}
          {mode === "pay" && balance > 0 && <>
            <div style={{ fontSize: 12, fontWeight: 700, color: BRAND.sub, letterSpacing: "0.06em", margin: "6px 0" }}>{pays.length ? t("RECORD ANOTHER PAYMENT") : t("RECORD THE PAYMENT")}</div>
            <div className="grid gap-x-3" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))" }}>
              <Field label={t("Amount received")}><input style={inputStyle} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
              <Field label={t("Paid by")}><select style={inputStyle} value={method} onChange={(e) => setMethod(e.target.value)}>{PAY_METHODS.map((m) => <option key={m}>{m}</option>)}</select></Field>
              <Field label={t("Date received")}><input style={inputStyle} type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
              <Field label={t("Check / ref # (optional)")}><input style={inputStyle} value={ref} onChange={(e) => setRef(e.target.value)} /></Field>
            </div>
            <Field label={t("Note on receipt (optional)")}><input style={inputStyle} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("e.g. 50% deposit, balance due on completion")} /></Field>
            <Btn kind="gold" disabled={!!busy} onClick={record}>{busy === "save" ? t("Saving…") : t("Save payment & create receipt")}</Btn>
          </>}
          {mode === "pay" && balance <= 0 && pays.length > 0 && <div style={{ color: BRAND.green, fontWeight: 700, fontSize: 14 }}>{t("Paid in full.")}</div>}
          {mode === "sch" && <>
            <div style={{ fontSize: 12, fontWeight: 700, color: BRAND.sub, letterSpacing: "0.06em", margin: "6px 0" }}>{sch0.start ? t("JOB SCHEDULE") : t("SCHEDULE THIS JOB")}</div>
            <div className="grid gap-x-3" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))" }}>
              <Field label={t("Start date")}><input style={inputStyle} type="date" value={sStart} onChange={(e) => setSStart(e.target.value)} /></Field>
              <Field label={t("Finish date (optional)")}><input style={inputStyle} type="date" value={sEnd} onChange={(e) => setSEnd(e.target.value)} /></Field>
            </div>
            <Field label={t("Crew / who is going")}><input style={inputStyle} value={sCrew} onChange={(e) => setSCrew(e.target.value)} placeholder={t("e.g. Marcus + 2 helpers")} /></Field>
            <Field label={t("Notes (gate code, materials to bring…)")}><input style={inputStyle} value={sNote} onChange={(e) => setSNote(e.target.value)} /></Field>
            <div className="flex gap-2 flex-wrap">
              <Btn kind="gold" disabled={!!busy} onClick={saveSchedule}>{busy === "sch" ? t("Saving…") : t("Save schedule")}</Btn>
              {sch0.start && <>
                <Btn kind="ghost" onClick={icsFile}>{t("Add to my calendar")}</Btn>
                {phoneDigits && <a href={"sms:" + phoneDigits + "?&body=" + encodeURIComponent(schText())} style={{ textDecoration: "none" }}><Btn kind="ghost">{t("Text the client")}</Btn></a>}
                {quote.clientEmail && <a href={"mailto:" + quote.clientEmail + "?subject=" + encodeURIComponent("Your project start date — " + COMPANY.name) + "&body=" + encodeURIComponent(schText())} style={{ textDecoration: "none" }}><Btn kind="ghost">{t("Email the client")}</Btn></a>}
                <Btn kind="danger" onClick={clearSchedule}>{t("Remove")}</Btn>
              </>}
            </div>
            {sch0.start && <div style={{ fontSize: 13, color: BRAND.sub, marginTop: 8 }}>{t("Saved: starts")} <b>{fmtDay2(sch0.start)}</b>{sch0.end ? " · finishes " + fmtDay2(sch0.end) : ""}{t(". Save any edits above to update it.")}</div>}
          </>}
          {mode === "co" && <>
            {cos.length > 0 && <div style={{ marginBottom: 12 }}>
              {cos.map((c) => (
                <div key={c.id} style={{ borderTop: `1px solid ${BRAND.line}`, padding: "8px 0", fontSize: 13.5 }}>
                  <div className="flex justify-between gap-2 flex-wrap"><span><b>{c.no}</b> · {c.desc}</span><span><b>{c.amount < 0 ? "−" + money(-c.amount) : "+" + money(c.amount)}</b> · <b style={{ color: c.status === "approved" ? BRAND.green : c.status === "declined" ? BRAND.red : BRAND.amber }}>{c.status.toUpperCase()}</b></span></div>
                  <div className="flex gap-2 flex-wrap" style={{ marginTop: 6 }}>
                    {c.status === "pending" && <Btn small kind="gold" onClick={() => setCO(c, "approved")}>{t("Client approved")}</Btn>}
                    {c.status === "pending" && <Btn small kind="ghost" onClick={() => setCO(c, "declined")}>{t("Client declined")}</Btn>}
                    {c.status !== "pending" && <Btn small kind="ghost" onClick={() => setCO(c, "pending")}>{t("Reopen")}</Btn>}
                    {phoneDigits && <a href={"sms:" + phoneDigits + "?&body=" + encodeURIComponent(coText(c))} style={{ textDecoration: "none" }}><Btn small kind="ghost">{t("Text for approval")}</Btn></a>}
                    {quote.clientEmail && <a href={"mailto:" + quote.clientEmail + "?subject=" + encodeURIComponent("Change order " + c.no + " — " + COMPANY.name) + "&body=" + encodeURIComponent(coText(c))} style={{ textDecoration: "none" }}><Btn small kind="ghost">{t("Email")}</Btn></a>}
                    <Btn small kind="danger" onClick={() => delCO(c)}>{t("Delete")}</Btn>
                  </div>
                </div>
              ))}
            </div>}
            <div style={{ fontSize: 12, fontWeight: 700, color: BRAND.sub, letterSpacing: "0.06em", margin: "6px 0" }}>{t("NEW CHANGE ORDER")}</div>
            <Field label={t("What changed")}><input style={inputStyle} value={cDesc} onChange={(e) => setCDesc(e.target.value)} placeholder={t("e.g. Add second coat in hallway, replace rotted fascia")} /></Field>
            <Field label={t("Amount (minus for a credit)")}><input style={inputStyle} inputMode="decimal" value={cAmt} onChange={(e) => setCAmt(e.target.value)} placeholder="450" /></Field>
            <Btn kind="gold" disabled={!!busy} onClick={addCO}>{busy === "co" ? t("Saving…") : t("Create change order")}</Btn>
            <div style={{ fontSize: 12, color: BRAND.sub, marginTop: 6 }}>{t("Send it to the client for a YES, then tap \"Client approved\". Approved change orders update the job total, balance, invoices and revenue. Approved total so far:")} <b>{money(coTotal(quote))}</b>.</div>
          </>}
          {mode === "inv" && <>
            {invs.length > 0 && <div style={{ marginBottom: 12 }}>
              {invs.map((v) => { const st = invStatus(v); return (
                <div key={v.id} className="flex justify-between items-center gap-2 flex-wrap" style={{ borderTop: `1px solid ${BRAND.line}`, padding: "7px 0", fontSize: 13.5 }}>
                  <span><b>{v.no}</b> · {money(v.amount)} {t("· due")} {fmtDay2(v.due)} · <b style={{ color: st === "paid" ? BRAND.green : st === "overdue" ? BRAND.red : BRAND.amber }}>{st === "paid" ? t("PAID") : st === "overdue" ? t("OVERDUE") : t("OPEN")}</b></span>
                  <span className="flex gap-2"><Btn small kind={invId === v.id ? "gold" : "ghost"} onClick={() => setInvId(v.id)}>{t("View invoice")}</Btn><Btn small kind="danger" onClick={() => removeInv(v)}>{t("Delete")}</Btn></span>
                </div>); })}
            </div>}
            {balance > 0 ? <>
              <div style={{ fontSize: 12, fontWeight: 700, color: BRAND.sub, letterSpacing: "0.06em", margin: "6px 0" }}>{invs.length ? t("CREATE ANOTHER INVOICE") : t("CREATE AN INVOICE")}</div>
              <div className="grid gap-x-3" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))" }}>
                <Field label={t("Amount to invoice")}><input style={inputStyle} inputMode="decimal" value={iAmt} onChange={(e) => setIAmt(e.target.value)} /></Field>
                <Field label={t("Due")}><select style={inputStyle} value={iTerms} onChange={(e) => setITerms(e.target.value)}><option value="0">{t("On receipt")}</option><option value="3">{t("In 3 days")}</option><option value="7">{t("In 7 days")}</option><option value="14">{t("In 14 days")}</option><option value="30">{t("In 30 days")}</option></select></Field>
              </div>
              <Field label={t("Online payment link (optional)")}><input style={inputStyle} value={iLink} onChange={(e) => setILink(e.target.value)} placeholder={t("https:// your Stripe, Square, PayPal or Venmo payment link")} /></Field>
              <Field label={t("How the client can pay")}><input style={inputStyle} value={iHow} onChange={(e) => setIHow(e.target.value)} /></Field>
              <Field label={t("Note on invoice (optional)")}><input style={inputStyle} value={iNote} onChange={(e) => setINote(e.target.value)} placeholder={t("e.g. 50% deposit to reserve your dates")} /></Field>
              <Btn kind="gold" disabled={!!busy} onClick={createInvoice}>{busy === "inv" ? t("Saving…") : t("Create invoice")}</Btn>
              <div style={{ fontSize: 12, color: BRAND.sub, marginTop: 6 }}>{t("Create a payment link in your own Stripe, Square or PayPal account and paste it here. The client pays you directly. Record the payment under Payments & receipts when it arrives, and the invoice turns PAID.")}</div>
            </> : <div style={{ color: BRAND.green, fontWeight: 700, fontSize: 14 }}>{t("Nothing left to invoice. Paid in full.")}</div>}
          </>}
          {err && <div style={{ color: BRAND.red, fontSize: 13, marginTop: 8 }}>{err}</div>}
        </div>

        {mode === "inv" && invShown && (() => { const v = invShown; const st = invStatus(v); const first = ""; return <>
          <div className="flex justify-end gap-2 mb-2 flex-wrap">
            {quote.clientPhone && <a href={"sms:" + String(quote.clientPhone).replace(/[^\d+]/g, "") + "?&body=" + encodeURIComponent(invText(v))} onClick={() => logInvSent(v, "text")} style={{ textDecoration: "none" }}><Btn small kind="gold">{t("Text link")}</Btn></a>}
            {quote.clientEmail && <a href={"mailto:" + quote.clientEmail + "?subject=" + encodeURIComponent("Invoice " + v.no + " from " + COMPANY.name) + "&body=" + encodeURIComponent(invText(v))} onClick={() => logInvSent(v, "email")} style={{ textDecoration: "none" }}><Btn small kind="gold">{t("Email")}</Btn></a>}
            {canShare && <Btn small kind="gold" disabled={!!busy} onClick={share}>{busy === "share" ? t("Making PDF…") : t("Send PDF")}</Btn>}
            <Btn small kind="primary" disabled={!!busy} onClick={download}>{busy === "pdf" ? t("Making PDF…") : t("Download PDF")}</Btn>
            <button onClick={() => window.print()} style={{ background: "transparent", color: "#fff", border: "1.5px solid rgba(255,255,255,0.5)", padding: "6px 14px", borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: "pointer" }}>{t("Print")}</button>
          </div>
          <div id="invoice-doc" style={{ background: "#fff", padding: "42px 46px", color: BRAND.ink }}>
            <div className="flex justify-between items-start gap-4" style={{ borderBottom: `3px solid ${BRAND.gold}`, paddingBottom: 14 }}>
              <div className="flex items-center gap-3">
                {COMPANY.logo ? <img src={COMPANY.logo} alt="" style={{ width: 54, height: 54, objectFit: "contain" }} /> : <div style={{ width: 54, height: 54, background: BRAND.navy, color: BRAND.gold, borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 700, fontSize: 24 }}>{COMPANY.initials}</div>}
                <div>
                  <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: 24, fontWeight: 700, color: BRAND.navy, lineHeight: 1 }}>{COMPANY.name}</div>
                  <div style={{ fontSize: 12, color: BRAND.sub, marginTop: 3 }}>{[COMPANY.phone, COMPANY.email, COMPANY.site].filter(Boolean).join(" · ")}</div>
                  {COMPANY.area && <div style={{ fontSize: 12, color: BRAND.sub }}>{COMPANY.area}</div>}
                </div>
              </div>
              <div style={{ textAlign: "right" }}>
                <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: 30, fontWeight: 700, color: BRAND.navy, letterSpacing: "0.06em" }}>{t("INVOICE")}</div>
                <div style={{ fontSize: 13 }}><b>{v.no}</b></div>
                <div style={{ fontSize: 13, color: BRAND.sub }}>{t("Issued")} {fmtDay2(v.issued)}</div>
              </div>
            </div>
            <div className="grid gap-4" style={{ gridTemplateColumns: "1fr 1fr", marginTop: 18 }}>
              <div><div style={lbl}>{t("BILL TO")}</div><div style={{ fontWeight: 700, marginTop: 3 }}>{quote.clientName || "—"}</div>{quote.clientAddress && <div style={{ fontSize: 13, color: BRAND.sub }}>{quote.clientAddress}</div>}{quote.clientPhone && <div style={{ fontSize: 13, color: BRAND.sub }}>{quote.clientPhone}</div>}{quote.clientEmail && <div style={{ fontSize: 13, color: BRAND.sub }}>{quote.clientEmail}</div>}</div>
              <div><div style={lbl}>{t("FOR")}</div><div style={{ fontWeight: 700, marginTop: 3 }}>{quote.jobTitle || t("Project")}</div><div style={{ fontSize: 13, color: BRAND.sub }}>{t("Quote")} {quote.quoteNo}</div><div style={{ fontSize: 13, marginTop: 6 }}><b>{t("Due")} {fmtDay2(v.due)}</b></div></div>
            </div>
            <table style={{ width: "100%", borderCollapse: "collapse", marginTop: 22, fontSize: 14 }}>
              <tbody>
                <tr style={{ background: BRAND.navy, color: "#fff" }}><td style={{ padding: "9px 12px", fontWeight: 700 }}>{t("Description")}</td><td style={{ padding: "9px 12px", textAlign: "right", fontWeight: 700 }}>{t("Amount")}</td></tr>
                <tr style={{ borderBottom: `1px solid ${BRAND.line}` }}><td style={{ padding: "10px 12px" }}>{v.note || (invs.length > 1 ? t("Payment request") : "Payment for " + (quote.jobTitle || "the project"))}</td><td style={{ padding: "10px 12px", textAlign: "right", fontWeight: 700 }}>{money(v.amount)}</td></tr>
              </tbody>
            </table>
            <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 12 }}>
              <div style={{ minWidth: 280, fontSize: 14 }}>
                <div className="flex justify-between" style={{ padding: "4px 0" }}><span>{t("Job total")}</span><span>{money(contract)}</span></div>
                <div className="flex justify-between" style={{ padding: "4px 0" }}><span>{t("Paid to date")}</span><span>{money(paid)}</span></div>
                <div className="flex justify-between" style={{ padding: "8px 0", borderTop: `2px solid ${BRAND.navy}`, fontWeight: 700, fontSize: 16 }}><span>{st === "paid" ? t("Amount paid") : t("Amount due")}</span><span>{money(v.amount)}</span></div>
              </div>
            </div>
            <div style={{ marginTop: 22, background: BRAND.paper, borderRadius: 8, padding: "12px 14px", fontSize: 14 }}>
              {st === "paid" ? <b style={{ color: BRAND.green }}>{t("PAID — thank you!")}</b> : <><b>{t("How to pay:")}</b> {v.how || t("Contact us to arrange payment.")}{v.payLink ? <div style={{ marginTop: 6 }}><b>{t("Pay online:")}</b> <span style={{ wordBreak: "break-all" }}>{v.payLink}</span></div> : null}</>}
            </div>
            <div style={{ marginTop: 22, fontSize: 13, color: BRAND.sub }}>{t("Thank you for your business. —")} {v.by || COMPANY.signer || COMPANY.name}, {COMPANY.name}</div>
          </div>
        </>; })()}

        {mode === "pay" && shown && <>
          <div className="flex justify-end gap-2 mb-2 flex-wrap">
            {canShare && <Btn small kind="gold" disabled={!!busy} onClick={share}>{busy === "share" ? t("Making PDF…") : t("Send to client")}</Btn>}
            <Btn small kind={canShare ? "primary" : "gold"} disabled={!!busy} onClick={download}>{busy === "pdf" ? t("Making PDF…") : t("Download PDF")}</Btn>
            <button onClick={() => window.print()} style={{ background: "transparent", color: "#fff", border: "1.5px solid rgba(255,255,255,0.5)", padding: "6px 14px", borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: "pointer" }}>{t("Print")}</button>
          </div>
          <div id="receipt-doc" style={{ background: "#fff", padding: "42px 46px", color: BRAND.ink }}>
            <div className="flex justify-between items-start gap-4" style={{ borderBottom: `3px solid ${BRAND.gold}`, paddingBottom: 14 }}>
              <div className="flex items-center gap-3">
                {COMPANY.logo ? <img src={COMPANY.logo} alt="" style={{ width: 54, height: 54, objectFit: "contain" }} /> : <div style={{ width: 54, height: 54, background: BRAND.navy, color: BRAND.gold, borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 700, fontSize: 24 }}>{COMPANY.initials}</div>}
                <div>
                  <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: 24, fontWeight: 700, color: BRAND.navy, lineHeight: 1 }}>{COMPANY.name}</div>
                  <div style={{ fontSize: 12, color: BRAND.sub, marginTop: 3 }}>{[COMPANY.phone, COMPANY.email, COMPANY.site].filter(Boolean).join(" · ")}</div>
                  {COMPANY.area && <div style={{ fontSize: 12, color: BRAND.sub }}>{COMPANY.area}</div>}
                </div>
              </div>
              <div style={{ textAlign: "right" }}>
                <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: 30, fontWeight: 700, color: BRAND.navy, letterSpacing: "0.06em" }}>{t("RECEIPT")}</div>
                <div style={{ fontSize: 13 }}><b>{shown.receiptNo}</b></div>
                <div style={{ fontSize: 13, color: BRAND.sub }}>{fmtDay2(shown.date)}</div>
              </div>
            </div>
            <div className="grid gap-4" style={{ gridTemplateColumns: "1fr 1fr", marginTop: 18 }}>
              <div><div style={lbl}>{t("RECEIVED FROM")}</div><div style={{ fontWeight: 700, marginTop: 3 }}>{quote.clientName || "—"}</div>{quote.clientAddress && <div style={{ fontSize: 13, color: BRAND.sub }}>{quote.clientAddress}</div>}{quote.clientPhone && <div style={{ fontSize: 13, color: BRAND.sub }}>{quote.clientPhone}</div>}{quote.clientEmail && <div style={{ fontSize: 13, color: BRAND.sub }}>{quote.clientEmail}</div>}</div>
              <div><div style={lbl}>{t("FOR")}</div><div style={{ fontWeight: 700, marginTop: 3 }}>{quote.jobTitle || t("Project")}</div><div style={{ fontSize: 13, color: BRAND.sub }}>{t("Quote")} {quote.quoteNo}</div></div>
            </div>
            <table style={{ width: "100%", borderCollapse: "collapse", marginTop: 22, fontSize: 14 }}>
              <tbody>
                <tr style={{ background: BRAND.navy, color: "#fff" }}><td style={{ padding: "9px 12px", fontWeight: 700 }}>{t("Payment")}</td><td style={{ padding: "9px 12px", textAlign: "right", fontWeight: 700 }}>{t("Amount")}</td></tr>
                <tr style={{ borderBottom: `1px solid ${BRAND.line}` }}><td style={{ padding: "10px 12px" }}>{shown.method}{shown.ref ? " · ref " + shown.ref : ""}{shown.note ? <div style={{ fontSize: 12.5, color: BRAND.sub }}>{shown.note}</div> : null}</td><td style={{ padding: "10px 12px", textAlign: "right", fontWeight: 700 }}>{money(Number(shown.amount))}</td></tr>
              </tbody>
            </table>
            <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 12 }}>
              <div style={{ minWidth: 280, fontSize: 14 }}>
                <div className="flex justify-between" style={{ padding: "4px 0" }}><span>{t("Job total")}</span><span>{money(contract)}</span></div>
                <div className="flex justify-between" style={{ padding: "4px 0" }}><span>{t("Paid to date")}</span><span>{money(paidThrough)}</span></div>
                <div className="flex justify-between" style={{ padding: "8px 0", borderTop: `2px solid ${BRAND.navy}`, fontWeight: 700, fontSize: 16 }}><span>{t("Balance due")}</span><span>{money(Math.max(0, contract - paidThrough))}</span></div>
              </div>
            </div>
            <div style={{ marginTop: 26, background: BRAND.paper, borderRadius: 8, padding: "12px 14px", fontSize: 14 }}>
              <b style={{ color: BRAND.green }}>{t("PAID — thank you!")}</b> {money(Number(shown.amount))} {t("received on")} {fmtDay2(shown.date)}.
            </div>
            <div style={{ marginTop: 26, fontSize: 13, color: BRAND.sub }}>{t("Received by")} {shown.by || COMPANY.signer || COMPANY.name} {t("for")} {COMPANY.name}.</div>
          </div>
        </>}
      </div>
    </div>
  );
}

/* All receipts in one place, with an export for the accountant. */
function ReceiptsView({ quotes, settings, onReceipt }) {
  const years = Array.from(new Set(quotes.flatMap((q) => paymentsOf(q).map((p) => String(p.date || "").slice(0, 4))).concat([String(new Date().getFullYear())]))).filter(Boolean).sort().reverse();
  const [year, setYear] = useState(years[0]);
  const rows = quotes.flatMap((q) => paymentsOf(q).map((p) => ({ q, p }))).filter((r) => String(r.p.date || "").slice(0, 4) === year).sort((a, b) => String(b.p.date).localeCompare(String(a.p.date)));
  const total = rows.reduce((n, r) => n + (Number(r.p.amount) || 0), 0);
  const byMonth = {};
  rows.forEach((r) => { const m = String(r.p.date).slice(0, 7); byMonth[m] = (byMonth[m] || 0) + (Number(r.p.amount) || 0); });
  const owed = quotes.filter((q) => q.status === "won" && !isVoid(q)).map((q) => ({ q, bal: Math.round((wonValue(q, settings) - paidOf(q)) * 100) / 100 })).filter((x) => x.bal > 0.009);
  const exportCsv = () => {
    const esc = (v) => { const t = String(v == null ? "" : v); return /[",\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
    const head = ["Date", "Receipt #", "Quote #", "Client", "Job", "Job address", "Payment method", "Reference", "Amount", "Job total", "Recorded by", "Note"];
    const lines = [head.join(",")].concat(rows.slice().reverse().map(({ q, p }) => [p.date, p.receiptNo, q.quoteNo, q.clientName, q.jobTitle, q.clientAddress, p.method, p.ref, (Number(p.amount) || 0).toFixed(2), wonValue(q, settings).toFixed(2), p.by, p.note].map(esc).join(",")));
    lines.push(["", "", "", "", "", "", "", "TOTAL", total.toFixed(2), "", "", ""].join(","));
    const blob = new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = (COMPANY.name + " receipts " + year).replace(/[^\w .\-]+/g, "") + ".csv";
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };
  return (
    <div className="grid gap-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h2 style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: 26, fontWeight: 700, color: BRAND.navy, letterSpacing: "0.03em" }}>{t("RECEIPTS & PAYMENTS")}</h2>
        <div className="flex gap-2 items-center">
          <select style={Object.assign({}, inputStyle, { width: "auto" })} value={year} onChange={(e) => setYear(e.target.value)}>{years.map((y) => <option key={y}>{y}</option>)}</select>
          <Btn kind="gold" disabled={!rows.length} onClick={exportCsv}>{t("Export CSV for taxes")}</Btn>
        </div>
      </div>
      <div className="grid gap-3" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))" }}>
        <Card style={{ padding: 14 }}><div style={{ fontSize: 11.5, fontWeight: 700, color: BRAND.sub, letterSpacing: "0.06em" }}>{t("RECEIVED IN")} {year}</div><div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: 30, fontWeight: 700, color: BRAND.green }}>{money(total)}</div></Card>
        <Card style={{ padding: 14 }}><div style={{ fontSize: 11.5, fontWeight: 700, color: BRAND.sub, letterSpacing: "0.06em" }}>{t("RECEIPTS")}</div><div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: 30, fontWeight: 700, color: BRAND.navy }}>{rows.length}</div></Card>
        <Card style={{ padding: 14 }}><div style={{ fontSize: 11.5, fontWeight: 700, color: BRAND.sub, letterSpacing: "0.06em" }}>{t("STILL OWED ON WON JOBS")}</div><div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: 30, fontWeight: 700, color: owed.length ? BRAND.amber : BRAND.navy }}>{money(owed.reduce((n, x) => n + x.bal, 0))}</div></Card>
      </div>
      {owed.length > 0 && <Card>
        <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: 19, fontWeight: 700, color: BRAND.navy, marginBottom: 6 }}>{t("WAITING FOR PAYMENT")}</div>
        {owed.map(({ q, bal }) => (
          <div key={q.id} className="flex justify-between items-center flex-wrap gap-2" style={{ borderTop: `1px solid ${BRAND.line}`, padding: "8px 0", fontSize: 14 }}>
            <span><b>{q.quoteNo}</b> · {q.clientName} {t("· balance")} <b style={{ color: BRAND.amber }}>{money(bal)}</b> of {money(wonValue(q, settings))}</span>
            <Btn small kind="gold" onClick={() => onReceipt(q)}>{t("Record payment")}</Btn>
          </div>
        ))}
      </Card>}
      <Card>
        <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: 19, fontWeight: 700, color: BRAND.navy, marginBottom: 6 }}>{t("RECEIPTS IN")} {year}</div>
        {rows.length === 0 ? <p style={{ fontSize: 13.5, color: BRAND.sub }}>{t("No payments recorded in")} {year}{t(". When a job is marked Won, record the client's payment and a receipt is created.")}</p> : rows.map(({ q, p }) => (
          <div key={p.id} className="flex justify-between items-center flex-wrap gap-2" style={{ borderTop: `1px solid ${BRAND.line}`, padding: "8px 0", fontSize: 14 }}>
            <span><b>{fmtDay2(p.date)}</b> · {p.receiptNo} · {q.clientName} · {p.method} · <b>{money(Number(p.amount))}</b></span>
            <Btn small kind="ghost" onClick={() => onReceipt(q)}>{t("Open")}</Btn>
          </div>
        ))}
        {Object.keys(byMonth).length > 1 && <div style={{ fontSize: 12.5, color: BRAND.sub, marginTop: 10 }}>{t("By month:")} {Object.keys(byMonth).sort().map((m) => new Date(m + "-15").toLocaleDateString("en-US", { month: "short" }) + " " + money(byMonth[m])).join(" · ")}</div>}
      </Card>
      <p style={{ fontSize: 12, color: BRAND.sub }}>{t("The CSV opens in Excel or Google Sheets. Give it to your accountant along with your expenses; this is a record of payments received, not tax advice.")}</p>
    </div>
  );
}

function signatureFingerprint(quote, settings) {
  return JSON.stringify({
    quoteNo: quote.quoteNo, client: [quote.clientName, quote.clientAddress, quote.clientEmail],
    title: quote.jobTitle, category: quote.category, description: quote.description, notes: quote.notes,
    scope: (quote.scopeItems || []).filter((item) => item.on).map((item) => item.text),
    exclusions: (quote.exclusions || []).filter((item) => item.on).map((item) => item.text),
    crew: [quote.crew, quote.days, quote.hoursPerDay, quote.laborRate],
    pricing: [quote.pricingMode, quote.items, computeQuote(quote, settings).total],
  });
}

function QuoteSignature({ quote, settings, role, onSign }) {
  const tl = docT(quote && quote.lang);
  const canvas = useRef(null);
  const stroke = useRef(null);
  const drawn = useRef(false);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const stored = quote.signatures && quote.signatures[role];
  const signature = stored && stored.fingerprint === signatureFingerprint(quote, settings) ? stored : null;
  const point = (event) => {
    const rect = canvas.current.getBoundingClientRect();
    return [(event.clientX - rect.left) * 700 / rect.width, (event.clientY - rect.top) * 220 / rect.height];
  };
  const start = (event) => {
    if (event.button !== 0 || stroke.current) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    stroke.current = { id: event.pointerId, point: point(event) };
  };
  const move = (event) => {
    if (!stroke.current || stroke.current.id !== event.pointerId) return;
    const next = point(event);
    const previous = stroke.current.point;
    if (Math.hypot(next[0] - previous[0], next[1] - previous[1]) < 1) return;
    const context = canvas.current.getContext("2d");
    context.strokeStyle = BRAND.navy;
    context.lineWidth = 3;
    context.lineCap = "round";
    context.beginPath(); context.moveTo(...previous); context.lineTo(...next); context.stroke();
    stroke.current.point = next; drawn.current = true;
  };
  const clear = () => {
    canvas.current.getContext("2d").clearRect(0, 0, 700, 220);
    stroke.current = null; drawn.current = false; setError("");
  };
  const save = async () => {
    if (!name.trim() || !drawn.current || !consent) return setError(tl("Enter the signer’s name, draw a signature, and confirm acceptance."));
    setBusy(true); setError("");
    try {
      await onSign(quote, role, {
        name: name.trim(), image: canvas.current.toDataURL("image/png"), at: new Date().toISOString(),
        fingerprint: signatureFingerprint(quote, settings), recordedBy: role === "client" ? "Client on contractor device" : "Contractor on device",
      });
      setOpen(false);
    } catch (failure) { setError(failure.message || tl("The signature could not be saved.")); }
    setBusy(false);
  };
  return <div>
    {signature ? <div><img src={signature.image} alt={role + " signature"} style={{ width: "100%", height: 75, objectFit: "contain" }} />
      <div style={{ fontSize: 12 }}>{signature.name} · {fmtDate(signature.at)}</div></div>
      : onSign ? <div className="siq-capture-control" data-html2canvas-ignore="true"><Btn small kind="ghost" onClick={() => { drawn.current = false; setOpen(true); }}>{docT(quote && quote.lang)("Capture signature")}: {role}</Btn></div>
      : <div style={{ height: 34, borderBottom: "1px solid #142641" }} />}
    {open && <div role="dialog" aria-modal="true" aria-label={role + " signature"} style={{ position: "fixed", inset: 0, background: "rgba(11,31,58,.7)", zIndex: 90, padding: 16, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ background: "#fff", padding: 20, borderRadius: 12, width: "100%", maxWidth: 480, maxHeight: "95dvh", overflow: "auto" }}>
        <h3 style={{ color: BRAND.navy, fontSize: 20, marginBottom: 10 }}>{role === "client" ? tl("CLIENT ACCEPTANCE") : tl("CONTRACTOR SIGNATURE")}</h3>
        <p style={{ marginBottom: 12 }}>{quote.quoteNo} · {money(computeQuote(quote, settings).total)}</p>
        <Field label={tl("Signer name")}><input style={inputStyle} maxLength={100} value={name} onChange={(event) => setName(event.target.value)} /></Field>
        <canvas ref={canvas} width={700} height={220} aria-label={tl("Draw signature")} onPointerDown={start} onPointerMove={move}
          onPointerUp={() => { stroke.current = null; }} onPointerCancel={() => { stroke.current = null; }}
          style={{ width: "100%", background: "#F7F5F0", border: "1px dashed #8FA0B8", borderRadius: 8, touchAction: "none" }} />
        <label className="flex items-start gap-2 mt-3" style={{ fontSize: 14 }}><input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} style={{ minHeight: 20, width: 20 }} />{tl("I have reviewed this quote, including its scope, total and terms, and agree to record my signature.")}</label>
        {error && <p role="alert" style={{ color: BRAND.red, marginTop: 10 }}>{error}</p>}
        <div className="flex flex-wrap gap-2 mt-4"><Btn small kind="ghost" disabled={busy} onClick={clear}>{tl("Clear")}</Btn>
          <Btn small kind="ghost" disabled={busy} onClick={() => setOpen(false)}>{tl("Cancel")}</Btn>
          <Btn small kind="gold" disabled={busy} onClick={save}>{busy ? tl("Saving…") : tl("Save signature")}</Btn></div>
      </div>
    </div>}
  </div>;
}

function PreviewModal({ quote, settings, users, me, onSign, onClose }) {
  const tl = docT(quote && quote.lang);
  const c = computeQuote(quote, settings);
  const author = users[quote.createdBy];
  /* Who prepared it: the name saved on the quote, or the author's profile.
     Leads filed automatically show the company instead. */
  const preparer = Object.assign({ name: "", email: "" }, (author && !quote.fromInbox) ? { name: author.name, email: author.email } : {}, quote.preparedBy || {});
  const isOwnerViewer = me && canManage(me);
  const voided = isVoid(quote);
  const releasable = !voided && ["approved", "sent", "negotiating", "won"].includes(quote.status);
  // A voided quote can never be printed or sent, by anyone.
  const canPrint = !voided && (isOwnerViewer || releasable);
  /* Stamped across every unapproved quote so a leaked screenshot identifies
     whoever had it open. Fixed at open time so it matches the activity log. */
  const viewerTag = useMemo(() => {
    const who = me ? me.name : "Unknown";
    const when = new Date().toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
    return quote.quoteNo + " · " + who + " · " + when;
  }, [quote.quoteNo, me]);
  useEffect(() => { logActivity(me ? me.name : "Unknown", "Previewed quote", quote.quoteNo); }, []);
  const doPrint = () => { logActivity(me ? me.name : "Unknown", "Printed / saved PDF", quote.quoteNo); window.print(); };

  /* A real PDF file, ready to attach to a text, email or Thumbtack message. */
  const [pdfBusy, setPdfBusy] = useState("");
  const [pdfErr, setPdfErr] = useState("");
  const fileName = (quote.quoteNo + " " + (quote.clientName || "Client") + " - " + COMPANY.name + " Quote").replace(/[^\w .\-]+/g, "").trim() + ".pdf";
  /* The page behind this window is often scrolled (a quote opened from far
     down the dashboard). The PDF maker measures from the top of the page, so
     a scrolled page came out as blank sheets. Capture from the top, then put
     the page back where it was. */
  const makePdf = async () => {
    const lib = await loadHtml2pdf();
    const el = document.getElementById("print-doc");
    const sx = window.scrollX, sy = window.scrollY;
    window.scrollTo(0, 0);
    try {
      // Phones can't draw a very tall canvas at double size; scale down when needed.
      const scale = Math.max(1, Math.min(2, 14000 / Math.max(1, el.scrollHeight)));
      const blob = await lib().set({
        margin: [6, 6, 8, 6],
        filename: fileName,
        image: { type: "jpeg", quality: 0.92 },
        html2canvas: { scale, useCORS: true, backgroundColor: "#ffffff", scrollX: 0, scrollY: 0 },
        jsPDF: { unit: "mm", format: "letter", orientation: "portrait" },
        pagebreak: { mode: ["css", "legacy"], avoid: ["tr", "li", ".keep-together"] },
      }).from(await nativePdfDocument(el)).outputPdf("blob");
      if (!blob || blob.size < 3000) throw new Error("The PDF came out empty. Use Print → Save as PDF instead.");
      return blob;
    } finally { window.scrollTo(sx, sy); }
  };
  const downloadPdf = async () => {
    setPdfErr(""); setPdfBusy("download");
    try {
      const blob = await makePdf();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = fileName;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      logActivity(me ? me.name : "Unknown", "Downloaded PDF", quote.quoteNo);
    } catch (e) { setPdfErr(e.message || "Couldn't make the PDF."); }
    setPdfBusy("");
  };
  const canShareFiles = typeof navigator !== "undefined" && !!navigator.share && !!navigator.canShare;
  const sharePdf = async () => {
    setPdfErr(""); setPdfBusy("share");
    try {
      const blob = await makePdf();
      const file = new File([blob], fileName, { type: "application/pdf" });
      if (!navigator.canShare({ files: [file] })) throw new Error("This device can't share files — use Download PDF instead.");
      const first = (quote.clientName || "").split(" ")[0];
      await navigator.share({
        files: [file], title: fileName,
        text: "Hi" + (first ? " " + first : "") + ", here is your quote from " + COMPANY.name + " (" + quote.quoteNo + "). Let me know if you have any questions. — " + (COMPANY.signer || COMPANY.name),
      });
      logActivity(me ? me.name : "Unknown", "Shared PDF", quote.quoteNo);
    } catch (e) {
      if (e && e.name !== "AbortError") setPdfErr(e.message || "Couldn't share the PDF.");
    }
    setPdfBusy("");
  };
  const validUntil = new Date(new Date(quote.createdAt).getTime() + 30 * 864e5);
  const goldLabel = { fontSize: 11, fontWeight: 700, letterSpacing: "0.1em", color: BRAND.gold };
  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(11,31,58,0.75)", zIndex: 50, overflowY: "auto", padding: "24px 12px" }} onClick={onClose}>
      <div style={{ maxWidth: 720, margin: "0 auto" }} onClick={(e) => e.stopPropagation()}>
        {pdfErr && <div style={{ background: "#F9E5E3", color: BRAND.red, borderRadius: 8, padding: "8px 12px", fontSize: 13, fontWeight: 600, marginBottom: 8 }}>{pdfErr}</div>}
        {!releasable && !voided && isOwnerViewer && (
          <div style={{ background: "#FBF3DE", color: BRAND.amber, borderRadius: 8, padding: "8px 12px", fontSize: 12.5, fontWeight: 700, marginBottom: 8 }}>{tl("Not approved yet — a PDF made now carries the DRAFT watermark. Close this, click \"Approve & create PDF\", and you get a clean copy to send.")}</div>
        )}
        <div className="flex justify-end gap-2 mb-2 flex-wrap">
          {canPrint
            ? <React.Fragment>
                {canShareFiles && <Btn small kind="gold" onClick={sharePdf} disabled={!!pdfBusy}>{pdfBusy === "share" ? tl("Making PDF…") : tl("Share PDF")}</Btn>}
                <Btn small kind={canShareFiles ? "primary" : "gold"} onClick={downloadPdf} disabled={!!pdfBusy}>{pdfBusy === "download" ? tl("Making PDF…") : tl("Download PDF")}</Btn>
                <button onClick={doPrint} style={{ background: "transparent", color: "#fff", border: "1.5px solid rgba(255,255,255,0.5)", padding: "6px 14px", borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: "pointer" }}>{tl("Print")}</button>
              </React.Fragment>
            : <span style={{ background: voided ? "#EDE7DC" : "#FBF3DE", color: voided ? "#7A6A55" : BRAND.amber, padding: "7px 14px", borderRadius: 8, fontSize: 13, fontWeight: 700 }}>{voided ? tl("This quote is void and cannot be printed") : tl("Printing unlocks after owner approval")}</span>}
          <button onClick={onClose} style={{ background: "transparent", color: "#fff", border: "1.5px solid rgba(255,255,255,0.5)", padding: "6px 14px", borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: "pointer" }}>{tl("Close")}</button>
        </div>
        <div id="print-doc" style={{ background: "#fff", padding: "42px 46px", color: BRAND.ink, position: "relative" }}>
          {!releasable && (
            <div style={{ position: "absolute", inset: 0, overflow: "hidden", pointerEvents: "none", zIndex: 5 }}>
              {/* Centre stamp */}
              <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
                <div style={{ transform: "rotate(-24deg)", fontFamily: "'Barlow Condensed', sans-serif", fontSize: 52, fontWeight: 700, color: "rgba(179,55,46,0.16)", border: "5px solid rgba(179,55,46,0.16)", padding: "8px 28px", borderRadius: 10, letterSpacing: "0.08em", whiteSpace: "nowrap", textAlign: "center" }}>
                  {voided ? tl("VOID · NOT VALID") : tl("DRAFT · NOT APPROVED")}
                  <div style={{ fontSize: 15, letterSpacing: "0.04em", marginTop: 4, fontFamily: "'Barlow', sans-serif" }}>{viewerTag}</div>
                </div>
              </div>
              {/* Tiled trace marks — a cropped screenshot still carries the name. */}
              <div style={{ position: "absolute", inset: "-20%", transform: "rotate(-24deg)", display: "flex", flexDirection: "column", justifyContent: "space-around" }}>
                {[0, 1, 2, 3, 4, 5, 6, 7].map((r) => (
                  <div key={r} style={{ display: "flex", justifyContent: "space-around", whiteSpace: "nowrap" }}>
                    {[0, 1, 2].map((col) => (
                      <span key={col} style={{ fontSize: 11, fontWeight: 600, color: "rgba(179,55,46,0.13)", letterSpacing: "0.06em" }}>{viewerTag}</span>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          )}
          {/* Letterhead */}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", borderBottom: `4px solid ${BRAND.gold}`, paddingBottom: 18, flexWrap: "wrap", gap: 12 }}>
            <div>
              {COMPANY.logo && <img src={COMPANY.logo} alt="" style={{ maxHeight: 56, maxWidth: 220, objectFit: "contain", display: "block", marginBottom: 4 }} />}
              <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: 30, fontWeight: 700, color: BRAND.navy, letterSpacing: "0.04em" }}>{COMPANY.name.toUpperCase()}</div>
              <div style={{ fontSize: 12, color: BRAND.sub }}>{COMPANY.tag}</div>
              {COMPANY.area && <div style={{ fontSize: 12, color: BRAND.sub }}>{COMPANY.area}</div>}
              {COMPANY.cities && <div style={{ fontSize: 12, color: BRAND.navy, fontWeight: 600 }}>{COMPANY.cities}</div>}
              <div style={{ fontSize: 12, color: BRAND.sub }}>{[COMPANY.phone, COMPANY.email, COMPANY.site].filter(Boolean).join(" · ")}</div>
            </div>
            <div style={{ textAlign: "right" }}>
              <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: 24, fontWeight: 700, color: BRAND.gold, letterSpacing: "0.1em" }}>{tl("QUOTE")}</div>
              <div style={{ fontSize: 13, fontWeight: 700 }}>{quote.quoteNo}</div>
              <div style={{ fontSize: 12, color: BRAND.sub }}>{tl("Date:")} {fmtDate(quote.createdAt)}</div>
              <div style={{ fontSize: 12, color: BRAND.sub }}>{tl("Valid until:")} {fmtDate(validUntil)}</div>
            </div>
          </div>

          {/* Client + job */}
          <div style={{ display: "flex", gap: 40, margin: "20px 0", flexWrap: "wrap" }}>
            <div style={{ flex: "1 1 220px" }}>
              <div style={goldLabel}>{tl("PREPARED FOR")}</div>
              <div style={{ fontWeight: 700, fontSize: 15 }}>{quote.clientName}</div>
              {quote.clientAddress ? <div style={{ fontSize: 13 }}>{quote.clientAddress}</div> : null}
              {quote.clientPhone ? <div style={{ fontSize: 13 }}>{quote.clientPhone}</div> : null}
              {quote.clientEmail ? <div style={{ fontSize: 13 }}>{quote.clientEmail}</div> : null}
            </div>
            <div style={{ flex: "1 1 220px" }}>
              <div style={goldLabel}>{tl("PROJECT")}</div>
              <div style={{ fontWeight: 700, fontSize: 15 }}>{quote.jobTitle || tl(quote.category)}</div>
              <div style={{ fontSize: 13, color: BRAND.sub }}>{tl(quote.category)} {tl("· Crew of")} {quote.crew} {tl("· Est.")} {quote.days} {tl("working day")}{quote.days > 1 ? "s" : ""}</div>
              <div style={{ fontSize: 13, color: BRAND.sub }}>{isLaborOnly(quote) ? tl("Labor only — materials supplied by client") : tl("Labor & materials")}</div>
            </div>
            <div style={{ flex: "1 1 180px" }}>
              <div style={goldLabel}>{quote.lang === "es" ? "SU CONTACTO EN " + (COMPANY.short || "SU PROYECTO").toUpperCase() : "YOUR " + (COMPANY.short || "PROJECT").toUpperCase() + " CONTACT"}</div>
              <div style={{ fontWeight: 700, fontSize: 15 }}>{preparer.name || COMPANY.name}</div>
              <div style={{ fontSize: 13 }}>{COMPANY.phone}</div>
              <div style={{ fontSize: 13 }}>{COMPANY.email}</div>
            </div>
          </div>

          {(quote.assessment || []).some((a) => a.on && a.title.trim()) ? (
            <div style={{ marginBottom: 18 }}>
              <div style={Object.assign({}, goldLabel, { marginBottom: 6 })}>{tl("SITE ASSESSMENT")}</div>
              {(quote.assessment || []).filter((a) => a.on && a.title.trim()).map((a) => (
                <div key={a.id} style={{ display: "flex", gap: 10, alignItems: "flex-start", marginBottom: 8, breakInside: "avoid" }}>
                  {findingPhoto(a, quote) ? <img src={pdfSrc(findingPhoto(a, quote))} alt="" style={{ width: 64, height: 64, objectFit: "cover", borderRadius: 4, flexShrink: 0 }} /> : null}
                  <div style={{ fontSize: 13, lineHeight: 1.5 }}>
                    <strong>{a.title}</strong>
                    {PRIORITY[a.priority] ? <span style={{ fontSize: 10.5, fontWeight: 700, color: PRIORITY[a.priority].color, marginLeft: 6, letterSpacing: "0.04em" }}>{PRIORITY[a.priority].label.toUpperCase()}</span> : null}
                    {a.detail ? <div style={{ color: BRAND.sub }}>{a.detail}</div> : null}
                  </div>
                </div>
              ))}
            </div>
          ) : null}

          {(quote.description || (quote.scopeItems || []).some((s) => s.on && s.text.trim())) ? (
            <div style={{ marginBottom: 18 }}>
              <div style={Object.assign({}, goldLabel, { marginBottom: 4 })}>{tl("SCOPE OF WORK")}</div>
              {quote.description ? <div style={{ fontSize: 13.5, lineHeight: 1.6, whiteSpace: "pre-wrap", marginBottom: 8 }}>{quote.description}</div> : null}
              {(quote.scopeItems || []).some((s) => s.on && s.text.trim()) ? (
                <ol style={{ fontSize: 13, lineHeight: 1.65, paddingLeft: 20, margin: 0 }}>
                  {(quote.scopeItems || []).filter((s) => s.on && s.text.trim()).map((s) => (
                    <li key={s.id} style={{ marginBottom: 2 }}>{tl(s.text)}</li>
                  ))}
                </ol>
              ) : null}
            </div>
          ) : null}

          {/* Line items */}
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13.5 }}>
            <thead>
              <tr style={{ background: BRAND.navy, color: "#fff" }}>
                <th style={{ textAlign: "left", padding: "8px 12px", fontFamily: "'Barlow Condensed', sans-serif", letterSpacing: "0.06em" }}>{tl("DESCRIPTION")}</th>
                <th style={{ textAlign: "right", padding: "8px 12px", width: 70 }}>{tl("QTY")}</th>
                <th style={{ textAlign: "right", padding: "8px 12px", width: 100 }}>{tl("UNIT")}</th>
                <th style={{ textAlign: "right", padding: "8px 12px", width: 110 }}>{tl("AMOUNT")}</th>
              </tr>
            </thead>
            <tbody>
              <tr style={{ borderBottom: `1px solid ${BRAND.line}` }}>
                <td style={{ padding: "9px 12px" }}>{tl("Professional labor — crew of")} {quote.crew}, {quote.days} {tl("day")}{quote.days > 1 ? "s" : ""} × {quote.hoursPerDay} {tl("hrs")}</td>
                <td style={{ textAlign: "right", padding: "9px 12px" }}>{quote.crew * quote.days * quote.hoursPerDay} {tl("hrs")}</td>
                <td style={{ textAlign: "right", padding: "9px 12px" }}>{money(quote.laborRate)}</td>
                <td style={{ textAlign: "right", padding: "9px 12px", fontWeight: 600 }}>{money(c.labor)}</td>
              </tr>
              {isLaborOnly(quote) ? (
                <tr style={{ borderBottom: `1px solid ${BRAND.line}` }}>
                  <td style={{ padding: "9px 12px", color: BRAND.sub }} colSpan={3}>{tl("Materials — supplied by client")}{(quote.items || []).length ? tl(" (shopping list below)") : ""}</td>
                  <td style={{ textAlign: "right", padding: "9px 12px", color: BRAND.sub }}>{tl("Not included")}</td>
                </tr>
              ) : quote.items.map((it) => (
                <tr key={it.id} style={{ borderBottom: `1px solid ${BRAND.line}` }}>
                  <td style={{ padding: "9px 12px" }}>{it.desc || tl("Item")}</td>
                  <td style={{ textAlign: "right", padding: "9px 12px", whiteSpace: "nowrap" }}>{it.qty}{it.unit ? " " + it.unit : ""}</td>
                  <td style={{ textAlign: "right", padding: "9px 12px" }}>{money(Number(it.price))}</td>
                  <td style={{ textAlign: "right", padding: "9px 12px", fontWeight: 600 }}>{money((Number(it.qty) || 0) * (Number(it.price) || 0))}</td>
                </tr>
              ))}
              <tr style={{ borderBottom: `1px solid ${BRAND.line}` }}>
                <td style={{ padding: "9px 12px" }}>{tl("Miscellaneous")}</td>
                <td style={{ textAlign: "right", padding: "9px 12px" }}>—</td>
                <td style={{ textAlign: "right", padding: "9px 12px" }}>—</td>
                <td style={{ textAlign: "right", padding: "9px 12px", fontWeight: 600 }}>{money(c.rawPrice - c.labor - c.materials)}</td>
              </tr>
            </tbody>
          </table>

          <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 12 }}>
            <div style={{ width: 280 }}>
              {c.discount > 0 ? (
                <React.Fragment>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13.5, padding: "3px 0" }}><span>{tl("Subtotal")}</span><span>{money(c.rawPrice)}</span></div>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13.5, padding: "3px 0", color: BRAND.green }}><span>{tl("Discount (")}{quote.discountPct}%)</span><span>−{money(c.discount)}</span></div>
                </React.Fragment>
              ) : null}
              <div style={{ display: "flex", justifyContent: "space-between", background: BRAND.navy, color: "#fff", padding: "10px 14px", borderRadius: 6, marginTop: 6 }}>
                <span style={{ fontFamily: "'Barlow Condensed', sans-serif", letterSpacing: "0.06em", fontSize: 16 }}>{tl("TOTAL INVESTMENT")}</span>
                <span style={{ fontWeight: 700, fontSize: 18 }}>{money(c.total)}</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, padding: "6px 2px", color: BRAND.sub }}>
                <span>{tl("Deposit to schedule (50%)")}</span><span style={{ fontWeight: 700, color: BRAND.ink }}>{money(c.deposit)}</span>
              </div>
            </div>
          </div>

          {/* How this compares — shown only when we really are at or under the typical local price. */}
          {(() => {
            const m = quote.aiDraft && marketFor(quote, quote.aiDraft.market);
            if (!m || quote.showMarket === false || c.total > m.high) return null;
            const savePct = Math.round((1 - c.total / ((m.low + m.high) / 2)) * 100);
            return (
              <div style={{ marginTop: 16, border: `1.5px solid ${BRAND.gold}`, borderRadius: 8, padding: "12px 14px", breakInside: "avoid" }}>
                <div style={Object.assign({}, goldLabel, { marginBottom: 6 })}>{tl("HOW THIS COMPARES")}</div>
                <div style={{ display: "flex", gap: 18, flexWrap: "wrap", alignItems: "flex-end" }}>
                  <div>
                    <div style={{ fontSize: 11.5, color: BRAND.sub }}>{tl("Typical local price for this scope")}</div>
                    <div style={{ fontSize: 17, fontWeight: 700, color: BRAND.sub }}>{money(m.low).replace(".00", "")} – {money(m.high).replace(".00", "")}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: 11.5, color: BRAND.sub }}>{"Your " + (COMPANY.short || "") + " price"}</div>
                    <div style={{ fontSize: 17, fontWeight: 700, color: BRAND.navy }}>{money(c.total)}</div>
                  </div>
                  {savePct >= 3 && <div style={{ background: BRAND.navy, color: "#fff", borderRadius: 6, padding: "6px 10px", fontSize: 13, fontWeight: 700 }}>{tl("About")} {savePct}{tl("% below the typical midpoint")}</div>}
                </div>
                <div style={{ fontSize: 10.5, color: BRAND.sub, marginTop: 6 }}>{tl("Typical range is our estimate of what licensed local contractors charge for comparable work")}{isLaborOnly(quote) ? tl(" (labor only)") : ""}{tl("; actual competitor quotes vary.")}</div>
              </div>
            );
          })()}

          <div style={{ marginTop: 16, breakInside: "avoid" }}>
            <div style={Object.assign({}, goldLabel, { marginBottom: 6 })}>{(quote.lang === "es" ? "POR QUÉ LOS CLIENTES ELIGEN A " : "WHY HOMEOWNERS CHOOSE ") + COMPANY.name.toUpperCase()}</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "6px 18px", fontSize: 12.5, lineHeight: 1.45 }}>
              {[
                ["Licensed & insured", "Your home and our crew are covered on every job."],
                ["Written, itemized pricing", "You see exactly what you pay for — no surprise add-ons."],
                ["90-day workmanship warranty", "If our work isn't right, we come back and make it right."],
                ["Changes approved in writing", "Nothing extra is done or billed without your OK."],
                ["Clean site, every day", "We protect your space and clean up before we leave."],
                ["One point of contact", quote.lang === "es" ? (preparer.name || "Su contacto en " + (COMPANY.short || "el proyecto")) + " lo acompaña de principio a fin." : (preparer.name || "Your " + (COMPANY.short || "project") + " contact") + " stays with your project start to finish."],
              ].map(([h, d]) => (
                <div key={h}><span style={{ color: BRAND.gold, fontWeight: 700 }}>✓ </span><strong>{tl(h)}</strong> — <span style={{ color: BRAND.sub }}>{tl(d)}</span></div>
              ))}
            </div>
          </div>

          {isLaborOnly(quote) && (quote.items || []).some((it) => (it.desc || "").trim()) ? (
            <div style={{ marginTop: 14, breakInside: "avoid" }}>
              <div style={Object.assign({}, goldLabel, { marginBottom: 4 })}>{tl("MATERIALS FOR THE CLIENT TO PURCHASE")}</div>
              <ul style={{ fontSize: 12.5, lineHeight: 1.6, paddingLeft: 18, margin: 0 }}>
                {(quote.items || []).filter((it) => (it.desc || "").trim()).map((it) => (
                  <li key={it.id} style={{ listStyle: "disc" }}>{it.desc}{it.qty ? " — " + it.qty + (it.unit ? " " + it.unit : "") : ""}</li>
                ))}
              </ul>
              <div style={{ fontSize: 11.5, color: BRAND.sub, marginTop: 4 }}>{tl("We're happy to pick these up for you — just ask and we'll quote labor + materials.")}</div>
            </div>
          ) : null}

          {quote.notes ? <div style={{ fontSize: 13, marginTop: 10, background: BRAND.paper, padding: "10px 14px", borderRadius: 6, whiteSpace: "pre-wrap" }}><strong>{tl("Note:")}</strong> {quote.notes}</div> : null}

          {(quote.attachments || []).some((a) => a.show) ? (
            <div style={{ marginTop: 18, breakInside: "avoid" }}>
              <div style={Object.assign({}, goldLabel, { marginBottom: 6 })}>{tl("PHOTO REFERENCE")}</div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))", gap: 8 }}>
                {(quote.attachments || []).filter((a) => a.show && attSrc(a)).map((a, i) => (
                  <img key={i} src={a.thumb || pdfSrc(a.url)} alt={"Site photo " + (i + 1)} style={{ width: "100%", height: 110, objectFit: "cover", borderRadius: 4, border: `1px solid ${BRAND.line}` }} />
                ))}
              </div>
            </div>
          ) : null}

          {(quote.exclusions || []).some((s) => s.on) ? (
            <div style={{ marginTop: 18 }}>
              <div style={Object.assign({}, goldLabel, { marginBottom: 6 })}>{tl("NOT INCLUDED IN THIS QUOTE")}</div>
              <ul style={{ fontSize: 12, lineHeight: 1.65, color: BRAND.sub, paddingLeft: 18, margin: 0 }}>
                {(quote.exclusions || []).filter((s) => s.on).map((s) => <li key={s.id}>{tl(s.text)}</li>)}
              </ul>
            </div>
          ) : null}

          {/* Terms */}
          <div style={{ marginTop: 22, borderTop: `1px solid ${BRAND.line}`, paddingTop: 14 }}>
            <div style={Object.assign({}, goldLabel, { marginBottom: 6 })}>{tl("TERMS & WHAT YOU CAN EXPECT")}</div>
            <ul style={{ fontSize: 12, lineHeight: 1.7, color: BRAND.sub, paddingLeft: 18, margin: 0 }}>
              <li>{tl("50% deposit due upon acceptance to reserve your project dates; balance due upon completion and walkthrough.")}</li>
              <li>{tl("All workmanship is backed by our 90-day workmanship warranty.")}</li>
              <li>{tl("Pricing is itemized and transparent — any change in scope will be quoted and approved in writing before extra work begins.")}</li>
              <li>{COMPANY.name} {tl("is licensed and insured. Job site is left clean at the end of each working day.")}</li>
              <li>{tl("This quote is valid for 30 days from the date above.")}</li>
            </ul>
          </div>

          {/* Signatures */}
          <div style={{ display: "flex", gap: 40, marginTop: 34 }}>
            {["Client acceptance", COMPANY.name + (preparer.name ? " — " + preparer.name : "")].map((who) => (
              <div key={who} style={{ flex: 1 }}>
                {IS_PLAY_APP && releasable
                  ? <QuoteSignature quote={quote} settings={settings} role={who === "Client acceptance" ? "client" : "contractor"} onSign={isOwnerViewer ? onSign : null} />
                  : <div style={{ borderBottom: `1.5px solid ${BRAND.ink}`, height: 34 }} />}
                <div style={{ fontSize: 11, color: BRAND.sub, marginTop: 4 }}>{who === "Client acceptance" ? tl("Client acceptance") : who} {tl("— signature & date")}</div>
              </div>
            ))}
          </div>

          <div style={{ textAlign: "center", marginTop: 28, fontSize: 11, color: BRAND.sub }}>{tl("Thank you for the opportunity to earn your business. —")} {COMPANY.name}
          </div>
        </div>
      </div>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById("root")).render(<ErrorBoundary><App /></ErrorBoundary>);
