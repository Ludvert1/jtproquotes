/* ============================================================
   S-I-Quotespro — /api/billing
   { idToken, action: "status" }              → the company's plan and billing state
   { idToken, action: "checkout", plan }      → a Stripe Checkout link (14-day trial, card saved)
   { idToken, action: "sync", sessionId? }    → refresh from Stripe after checkout / later
   { idToken, action: "portal" }              → Stripe customer portal (card, plan, cancel)

   Only a company's owner can start or change billing. JTProconstruction's
   own workspace is never billed. After checkout, the card is checked with
   a $1 hold that is released straight away (never captured), and the plan
   price is charged automatically when the trial ends.
============================================================ */

const { bad, parseBody, verifyCaller, getDocAsServer, setDocAsServer } = require("./_lib");
const { withMonitor } = require("./_monitor");
const { HOLIDAY, holidayActive, PLANS, TRIAL_DAYS, stripe, stripeOn, testMode, priceFor, portalConfig, billingFields } = require("./_stripe");
const { loadCompany, accessOf, trialCap, quotesUsed, TRIAL_QUOTES } = require("./_access");
const { alertOwner } = require("./_monitor");

/* Offers shown before someone cancels. Each one can be used once per company. */
const SAVE_OFFERS = {
  extend14: { label: "2 extra weeks free" },
  off35: { label: "35% off your next month", pct: 35 },
  off50: { label: "50% off your next month", pct: 50 },
};
async function saveCoupon(pct) {
  const id = "siq_save" + pct;
  try { const c = await stripe("GET", "coupons/" + id); if (c && c.id) return id; } catch {}
  await stripe("POST", "coupons", { id, percent_off: pct, duration: "once", name: pct + "% off next month (thanks for staying)" }, "siq-coupon-save" + pct);
  return id;
}

const DAY = 864e5;

function originOf(req) {
  const o = String(req.headers.origin || "");
  if (/^https:\/\/([\w-]+\.)*(s-i-quotespro\.com|jtproconstruction\.com|vercel\.app)$/.test(o)) return o;
  if (/^http:\/\/localhost(:\d+)?$/.test(o)) return o;
  return "https://www.s-i-quotespro.com";
}

async function saveCompany(cid, patch) {
  const co = await loadCompany(cid);
  const next = Object.assign({}, co, patch);
  delete next._createTime;
  await setDocAsServer("companies/" + cid, next);
  return next;
}

/* 25% off the first paid month for referred companies. "Repeating, 1 month"
   counts from sign-up, so it covers the first charge after the 14-day trial. */
async function referralCoupon() {
  const id = "siq_ref25";
  try { const c = await stripe("GET", "coupons/" + id); if (c && c.id) return id; } catch {}
  await stripe("POST", "coupons", { id, percent_off: 25, duration: "repeating", duration_in_months: 1, name: "Referral: 25% off first month" }, "siq-coupon-ref25");
  return id;
}

/* Holiday promo coupon: 50% off the first paid month. "Repeating, 1 month"
   counts from sign-up, so it covers the first charge after the free trial.
   It can't be redeemed after the promo ends. */
async function holidayCoupon() {
  const id = HOLIDAY.coupon;
  try { const c = await stripe("GET", "coupons/" + id); if (c && c.id) return id; } catch {}
  await stripe("POST", "coupons", {
    id, percent_off: HOLIDAY.pct, duration: "repeating", duration_in_months: 1,
    redeem_by: Math.floor(new Date(HOLIDAY.ends).getTime() / 1000),
    name: "Holiday promo: " + HOLIDAY.pct + "% off first month",
  }, "siq-coupon-" + id);
  return id;
}

function publicView(co) {
  if (co.reviewDemo === true) return {
    access: accessOf(co), reviewDemo: true,
    trialDaysLeft: 0, quotesUsed: Number(co.trialQuotesUsed || 0), quoteLimit: null,
    trialAvailable: false, referralDiscount: false,
    plan: "Review demo", billingStatus: "Review access", trialEnds: "",
    currentPeriodEnd: "", cancelAtPeriodEnd: false, hasCard: false, cardCheck: "",
    offersUsed: [], testMode: testMode(), enabled: stripeOn(), plans: [],
  };
  const left = co.trialEnds ? Math.max(0, Math.ceil((new Date(co.trialEnds).getTime() - Date.now()) / DAY)) : 0;
  const used = Number(co.trialQuotesUsed || 0);
  return {
    access: accessOf(co), trialDaysLeft: left,
    quotesUsed: used, quoteLimit: TRIAL_QUOTES,
    // Can a new checkout still start with free days? (not once the 7 free quotes are used)
    trialAvailable: !co.stripeSubscriptionId && left > 0 && used < TRIAL_QUOTES, referralDiscount: !!co.referredBy && !co.stripeSubscriptionId && !holidayActive(),
    holiday: !co.stripeSubscriptionId && holidayActive() ? { pct: HOLIDAY.pct, ends: HOLIDAY.ends } : null,
    plan: co.plan || "trial", billingStatus: co.billingStatus || "", trialEnds: co.trialEnds || "",
    currentPeriodEnd: co.currentPeriodEnd || "", cancelAtPeriodEnd: !!co.cancelAtPeriodEnd,
    hasCard: !!co.stripeSubscriptionId, cardCheck: co.cardCheck || "",
    offersUsed: co.retentionOffers || [],
    testMode: testMode(), enabled: stripeOn(),
    plans: Object.keys(PLANS).map((k) => ({ id: k, name: PLANS[k].name, price: PLANS[k].amount / 100, users: PLANS[k].users, blurb: PLANS[k].blurb })),
  };
}

/* $1 authorization on the saved card, cancelled at once so it is never
   charged — confirms the card is real and has funds. Done once. */
async function cardCheck(cid, co, sub) {
  if (co.cardCheckedAt) return co;
  const pm = sub.default_payment_method && (sub.default_payment_method.id || sub.default_payment_method);
  if (!pm) return co;
  let result = "ok";
  try {
    const pi = await stripe("POST", "payment_intents", {
      amount: 100, currency: "usd", customer: co.stripeCustomerId, payment_method: pm,
      capture_method: "manual", confirm: true, off_session: true, payment_method_types: ["card"],
      description: "S-I-Quotespro card check — $1 hold, released automatically",
      metadata: { siq_company: cid, purpose: "card_check" },
    }, "siq-cardcheck-" + cid + "-" + pm);
    if (pi.status === "requires_capture") await stripe("POST", "payment_intents/" + pi.id + "/cancel", {});
    else result = pi.status === "requires_action" ? "needs_auth" : "failed";
    if (pi.status !== "requires_capture" && pi.status !== "canceled") { try { await stripe("POST", "payment_intents/" + pi.id + "/cancel", {}); } catch {} }
  } catch (e) {
    // A real decline comes back as a card error; anything else is our problem, not the customer's card.
    result = e.stripe && e.stripe.type === "card_error" ? "declined" : "unchecked";
    if (result === "unchecked") console.error("[billing] card check:", e.message);
  }
  return saveCompany(cid, { cardCheck: result, cardCheckedAt: new Date().toISOString() });
}

/* If checkout finished but the browser never came back, find the subscription
   on the customer so we never sell the same company a second plan. */
async function adoptExisting(cid, co) {
  if (co.stripeSubscriptionId || !co.stripeCustomerId || !stripeOn()) return co;
  const list = await stripe("GET", "subscriptions", { customer: co.stripeCustomerId, status: "all", limit: 10 });
  const live = (list.data || []).find((x) => ["trialing", "active", "past_due"].includes(x.status));
  return live ? syncFromStripe(cid, co, "", live.id) : co;
}

async function syncFromStripe(cid, co, sessionId, knownSubId) {
  let subId = knownSubId || co.stripeSubscriptionId || "";
  let customer = co.stripeCustomerId || "";
  if (sessionId) {
    const s = await stripe("GET", "checkout/sessions/" + encodeURIComponent(sessionId));
    if (s.client_reference_id !== cid) throw Object.assign(new Error("That checkout belongs to another account."), { code: 403 });
    subId = s.subscription || subId;
    customer = s.customer || customer;
  }
  if (!subId) return co;
  let sub;
  try { sub = await stripe("GET", "subscriptions/" + subId, { expand: ["default_payment_method"] }); }
  catch (e) {
    // A subscription Stripe has never heard of (or was deleted): forget it instead of trusting it.
    if (e.stripe && e.stripe.code === "resource_missing") {
      return saveCompany(cid, { stripeSubscriptionId: "", billingStatus: "", billingSyncedAt: new Date().toISOString() });
    }
    throw e;
  }
  if (sub.metadata && sub.metadata.siq_company && sub.metadata.siq_company !== cid) {
    throw Object.assign(new Error("That subscription belongs to another account."), { code: 403 });
  }
  co = await saveCompany(cid, Object.assign({ stripeCustomerId: customer || sub.customer }, billingFields(sub), co.referredBy ? { referralDiscountUsed: true } : {}));
  return cardCheck(cid, co, sub);
}

const handler = async (req, res) => {
  if (req.method !== "POST") return bad(res, 405, "POST only.");
  const body = parseBody(req);
  if (!body) return bad(res, 400, "Missing or invalid request body.");
  const idToken = typeof body.idToken === "string" ? body.idToken : "";
  if (!idToken) return bad(res, 401, "Sign in again.");
  let caller;
  try { caller = await verifyCaller(idToken); } catch { return bad(res, 503, "Couldn't check your sign-in just now."); }
  if (!caller) return bad(res, 403, "Your account isn't approved.");
  if (!caller.companyId) return res.status(200).json({ exempt: true }); // JTProconstruction's own workspace
  if (!process.env.FIREBASE_SERVICE_ACCOUNT) return bad(res, 503, "Billing needs FIREBASE_SERVICE_ACCOUNT in Vercel.");

  const cid = caller.companyId;
  const action = String(body.action || "status");
  const isOwner = caller.role === "owner";

  try {
    let co = await loadCompany(cid);
    await quotesUsed(cid, co);

    if (action === "status") {
      // Refresh from Stripe now and then, and whenever a trial or period has run out.
      const stale = !co.billingSyncedAt || Date.now() - new Date(co.billingSyncedAt).getTime() > 6 * 3600e3
        || (co.trialEnds && new Date(co.trialEnds).getTime() < Date.now() && co.billingStatus === "trialing")
        || (co.currentPeriodEnd && new Date(co.currentPeriodEnd).getTime() < Date.now());
      if (stripeOn() && co.stripeSubscriptionId && stale) { try { co = await syncFromStripe(cid, co); } catch (e) { console.error("[billing] sync:", e.message); } }
      if (stripeOn() && !co.stripeSubscriptionId && co.stripeCustomerId) { try { co = await adoptExisting(cid, co); } catch (e) { console.error("[billing] adopt:", e.message); } }
      return res.status(200).json(publicView(co));
    }

    if (!isOwner) return bad(res, 403, "Only the company's owner can change billing.");

    if (action === "sync") {
      co = await syncFromStripe(cid, co, typeof body.sessionId === "string" ? body.sessionId.slice(0, 200) : "");
      return res.status(200).json(publicView(co));
    }

    // Free quotes used up while the card-on-file trial is still running: start the paid plan now.
    if (action === "startNow") {
      if (!co.stripeSubscriptionId || co.billingStatus !== "trialing") return bad(res, 400, "There's no trial to end. Choose a plan instead.");
      await stripe("POST", "subscriptions/" + co.stripeSubscriptionId, { trial_end: "now", proration_behavior: "none" }, "siq-startnow-" + co.stripeSubscriptionId);
      co = await syncFromStripe(cid, co);
      await quotesUsed(cid, co);
      return res.status(200).json(publicView(co));
    }

    /* ---- Cancelling: offers first, cancel always one tap away ---- */
    if (action === "saveOffer") {
      const offer = String(body.offer || "");
      if (!SAVE_OFFERS[offer]) return bad(res, 400, "Pick an offer.");
      if (!co.stripeSubscriptionId || !["trialing", "active", "past_due"].includes(co.billingStatus)) return bad(res, 400, "There's no active plan to apply this to.");
      const used = co.retentionOffers || [];
      if (used.includes(offer)) return bad(res, 409, "You've already used that offer.");
      const subId = co.stripeSubscriptionId;
      if (offer === "extend14") {
        // Push the next charge back 14 days: the trial (or the current month) runs 2 weeks longer.
        const anchor = co.billingStatus === "trialing" && co.trialEnds ? new Date(co.trialEnds).getTime() : new Date(co.currentPeriodEnd || Date.now()).getTime();
        const until = Math.floor((Math.max(anchor, Date.now()) + 14 * DAY) / 1000);
        await stripe("POST", "subscriptions/" + subId, { trial_end: until, proration_behavior: "none", cancel_at_period_end: false }, "siq-save-extend-" + subId);
      } else {
        await stripe("POST", "subscriptions/" + subId, { discounts: [{ coupon: await saveCoupon(SAVE_OFFERS[offer].pct) }], cancel_at_period_end: false }, "siq-save-" + offer + "-" + subId);
      }
      co = await saveCompany(cid, { retentionOffers: used.concat([offer]), lastSaveOffer: { offer, at: new Date().toISOString(), reason: String(body.reason || "").slice(0, 200) } });
      co = await syncFromStripe(cid, co);
      try { await alertOwner("Saved a cancellation: " + (co.name || cid), `${co.name || cid} was about to cancel (${String(body.reason || "no reason given")}) and took "${SAVE_OFFERS[offer].label}".`); } catch {}
      return res.status(200).json(publicView(co));
    }
    if (action === "cancel") {
      if (!co.stripeSubscriptionId) return bad(res, 400, "There's no plan to cancel.");
      const reason = String(body.reason || "").slice(0, 200), detail = String(body.detail || "").slice(0, 1000);
      await stripe("POST", "subscriptions/" + co.stripeSubscriptionId, { cancel_at_period_end: true, cancellation_details: { comment: (reason + (detail ? " — " + detail : "")).slice(0, 500) } });
      co = await saveCompany(cid, { cancelReason: reason, cancelDetail: detail, cancelRequestedAt: new Date().toISOString() });
      co = await syncFromStripe(cid, co);
      try { await alertOwner("Cancellation: " + (co.name || cid), `${co.name || cid} (${co.ownerEmail || ""}) cancelled. Plan ends ${String(co.currentPeriodEnd || co.trialEnds || "").slice(0, 10)}.\nReason: ${reason || "—"}${detail ? "\n\"" + detail + "\"" : ""}\n\nA personal call before that date can still win them back.`); } catch {}
      return res.status(200).json(publicView(co));
    }
    if (action === "resume") {
      if (!co.stripeSubscriptionId) return bad(res, 400, "There's no plan to resume.");
      await stripe("POST", "subscriptions/" + co.stripeSubscriptionId, { cancel_at_period_end: false });
      co = await saveCompany(cid, { cancelReason: "", cancelDetail: "", cancelRequestedAt: "" });
      co = await syncFromStripe(cid, co);
      try { await alertOwner("Came back: " + (co.name || cid), `${co.name || cid} turned their subscription back on.`); } catch {}
      return res.status(200).json(publicView(co));
    }

    if (action === "portal") {
      if (!co.stripeCustomerId) return bad(res, 400, "Choose a plan first.");
      const configuration = await portalConfig();
      const s = await stripe("POST", "billing_portal/sessions", { customer: co.stripeCustomerId, return_url: originOf(req) + "/?billing=back", configuration });
      return res.status(200).json({ url: s.url });
    }

    if (action === "checkout") {
      const plan = String(body.plan || "");
      if (!PLANS[plan]) return bad(res, 400, "Pick a plan: starter, pro or team.");
      co = await adoptExisting(cid, co);
      if (co.stripeSubscriptionId && ["trialing", "active", "past_due"].includes(co.billingStatus)) {
        return bad(res, 409, "You already have a plan. Use Manage billing to change it.");
      }
      if (!co.stripeCustomerId) {
        const cust = await stripe("POST", "customers", {
          email: co.ownerEmail || caller.email, name: co.name || "", metadata: { siq_company: cid },
        }, "siq-customer-" + cid);
        co = await saveCompany(cid, { stripeCustomerId: cust.id });
      }
      // Whatever is left of the 14-day trial that started when the company was created
      // (never a fresh trial for a company that cancels and comes back).
      const ends = trialCap(co);
      // No free days left once the 7 free quotes are used: the plan starts today.
      const daysLeft = Number(co.trialQuotesUsed || 0) >= TRIAL_QUOTES ? 0 : Math.ceil((ends - Date.now()) / DAY);
      const origin = originOf(req);
      const session = await stripe("POST", "checkout/sessions", {
        mode: "subscription", customer: co.stripeCustomerId, client_reference_id: cid,
        line_items: [{ price: await priceFor(plan), quantity: 1 }],
        payment_method_collection: "always",
        // Until Dec 31: everyone gets the holiday 50% off their first paid month (better than the
        // 25% referral, and Stripe allows one discount). After that: referred companies get 25%
        // off their first paid month; others may type a promo code.
        ...(holidayActive() ? { discounts: [{ coupon: await holidayCoupon() }] }
          : co.referredBy && !co.referralDiscountUsed ? { discounts: [{ coupon: await referralCoupon() }] } : { allow_promotion_codes: true }),
        subscription_data: Object.assign({ metadata: { siq_company: cid, siq_plan: plan } }, daysLeft >= 1 ? { trial_period_days: Math.min(daysLeft, TRIAL_DAYS) } : {}),
        custom_text: { submit: { message: daysLeft >= 1
          ? "Nothing is charged today. Your card gets a $1 hold that's released right away. Your plan starts when your free trial ends: after 14 days or your 7th quote, whichever comes first. Cancel any time before then."
          : "Your plan starts today. Cancel any time." } },
        success_url: origin + "/?billing=done&session_id={CHECKOUT_SESSION_ID}",
        cancel_url: origin + "/?billing=cancel",
      });
      return res.status(200).json({ url: session.url });
    }

    return bad(res, 400, "Unknown action.");
  } catch (e) {
    console.error("[billing]", action, e.message);
    return bad(res, e.code && e.code < 600 ? e.code : 502, e.message || "Billing didn't respond. Try again.");
  }
};

module.exports = withMonitor("billing", handler);
