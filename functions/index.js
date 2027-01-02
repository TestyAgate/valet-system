const crypto = require("node:crypto");
const { onValueWritten, onValueCreated, onValueDeleted } = require("firebase-functions/v2/database");
const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { defineSecret, defineString } = require("firebase-functions/params");
const admin = require("firebase-admin");

const resendApiKey = defineSecret("RESEND_API_KEY");
const leadAlertEmailsParam = defineString("LEAD_ALERT_EMAILS", { default: "" });

const LEAD_FROM_EMAIL = "Tapbring <alerts@tapbring.com>";
const SAFE_UID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
const SAFE_VENUE_ID_RE = /^[a-zA-Z0-9_-]{1,64}$/;
const SAFE_TICKET_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
const ALLOWED_PLAN_IDS = new Set(["essential", "boutique", "signature", "elite", "enterprise"]);
const PLAN_NAMES_BY_ID = {
  essential: "Essential",
  boutique: "Boutique",
  signature: "Signature",
  elite: "Elite",
  enterprise: "Enterprise"
};

admin.initializeApp();
const db = admin.database();
const messaging = admin.messaging();

function getLeadAlertEmails() {
  return String(leadAlertEmailsParam.value() || "")
    .split(",")
    .map((addr) => addr.trim())
    .filter((addr) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(addr));
}

function sha256Key(value) {
  return crypto.createHash("sha256").update(String(value || "")).digest("hex").slice(0, 24);
}

function stripControlChars(value) {
  return String(value || "").replace(/[\r\n\t\x00-\x1f\x7f]+/g, " ").replace(/\s+/g, " ").trim();
}

function getClientIp(request) {
  const xff = request.rawRequest?.headers?.["x-forwarded-for"];
  if (typeof xff === "string" && xff.trim()) {
    return xff.split(",")[0].trim();
  }
  if (Array.isArray(xff) && xff.length > 0) {
    return String(xff[0]).split(",")[0].trim();
  }
  return String(request.rawRequest?.ip || request.rawRequest?.socket?.remoteAddress || "unknown").trim();
}

async function writeAuditLog(eventType, details = {}) {
  try {
    await db.ref("auditLogs").push({
      eventType: String(eventType),
      timestamp: Date.now(),
      ...details
    });
  } catch (err) {
    console.error("Failed writing audit log:", eventType, err?.message || err);
  }
}

async function consumeFixedWindowRateLimit(path, { maxCount, windowMs }) {
  const now = Date.now();
  const limitRef = db.ref(path);
  let allowed = false;
  let finalCount = 0;

  await limitRef.transaction((current) => {
    const entry = current && typeof current === "object" ? current : null;
    if (!entry || typeof entry.resetAt !== "number" || now >= entry.resetAt) {
      allowed = true;
      finalCount = 1;
      return { count: 1, resetAt: now + windowMs, updatedAt: now };
    }
    const nextCount = (Number(entry.count) || 0) + 1;
    if (nextCount > maxCount) {
      allowed = false;
      finalCount = Number(entry.count) || maxCount;
      return entry;
    }
    allowed = true;
    finalCount = nextCount;
    return { count: nextCount, resetAt: entry.resetAt, updatedAt: now };
  });

  return { allowed, count: finalCount };
}

async function isRateLimitLocked(path) {
  const snap = await db.ref(path).get();
  if (!snap.exists()) return false;
  const val = snap.val();
  return Boolean(val && typeof val.lockedUntil === "number" && val.lockedUntil > Date.now());
}

async function recordFailureLockout(path, { maxFailures, lockoutMs }) {
  const now = Date.now();
  let newlyLocked = false;
  let failCount = 0;

  await db.ref(path).transaction((current) => {
    const entry = current && typeof current === "object" ? current : null;
    const isWindowActive =
      entry &&
      ((typeof entry.lockedUntil === "number" && entry.lockedUntil > now) ||
        (typeof entry.windowResetAt === "number" && entry.windowResetAt > now));

    if (!isWindowActive) {
      failCount = 1;
      newlyLocked = maxFailures <= 1;
      return {
        failures: 1,
        windowResetAt: now + lockoutMs,
        lockedUntil: newlyLocked ? now + lockoutMs : 0,
        updatedAt: now
      };
    }

    const nextFailures = (Number(entry.failures) || 0) + 1;
    failCount = nextFailures;
    const wasLocked = typeof entry.lockedUntil === "number" && entry.lockedUntil > now;
    const shouldLock = nextFailures >= maxFailures;
    newlyLocked = shouldLock && !wasLocked;

    return {
      failures: nextFailures,
      windowResetAt: entry.windowResetAt || now + lockoutMs,
      lockedUntil: shouldLock ? now + lockoutMs : (entry.lockedUntil || 0),
      updatedAt: now
    };
  });

  return { newlyLocked, failCount };
}

async function clearFailureLockout(path) {
  await db.ref(path).remove().catch(() => {});
}

function normalizeLookupToken(value) {
  return String(value || "")
    .trim()
    .toUpperCase()
    .replace(/[\s\-–—._/]+/g, "");
}

function normalizePassCode(value) {
  const raw = String(value || "").trim().toUpperCase();
  if (!raw) return "";
  return raw.replace(/^VIP[\s\-–—]*/i, "").replace(/[\s\-–—._/]+/g, "");
}

function doesTicketMatchCar(tk, car) {
  if (!tk || !car || tk.status === "retrieved") return false;

  const tkCustomerId = String(tk.customerId || "").trim();
  const targetCustomerId = String(car.customerId || "").trim();

  // Tier 1: Strict carId / garageCarId match
  const tkCarId = String(tk.carId || tk.garageCarId || "").trim();
  if (tkCarId) {
    const targetCarId = String(car.id || car.carId || car.garageCarId || "").trim();
    if (!targetCarId || tkCarId !== targetCarId) return false;
    if (tkCustomerId && targetCustomerId && tkCustomerId !== targetCustomerId) return false;
    return true;
  }

  // Tier 2: Strict vipCode / rawCode match
  const tkCode = normalizePassCode(tk.vipCode || tk.rawCode);
  if (tkCode) {
    const targetCode = normalizePassCode(car.rawCode || car.vipCode);
    if (!targetCode || tkCode !== targetCode) return false;
    if (tkCustomerId && targetCustomerId && tkCustomerId !== targetCustomerId) return false;
    return true;
  }

  // Tier 3: Legacy iOS 1.0 / manual walk-up fallback
  if (tkCustomerId && targetCustomerId && tkCustomerId !== targetCustomerId) return false;

  const tkPlate = normalizeLookupToken(tk.vehicle?.licensePlate || tk.plateKey);
  const targetPlate = normalizeLookupToken(car.licensePlate);
  if (!tkPlate || !targetPlate || tkPlate !== targetPlate) return false;

  const tkMake = String(tk.vehicle?.make || "").trim().toUpperCase();
  const targetMake = String(car.make || "").trim().toUpperCase();
  if (tkMake && targetMake && tkMake !== targetMake) return false;

  const tkModel = String(tk.vehicle?.model || "").trim().toUpperCase();
  const targetModel = String(car.model || "").trim().toUpperCase();
  if (tkModel && targetModel && tkModel !== targetModel) return false;

  return true;
}

const MAX_PARTIAL_PLATE_MATCHES = 10;

exports.lookupGuestPass = onCall(
  { region: "europe-west1", enforceAppCheck: true },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "Sign in required.");
    }

    const callerSnap = await db.ref(`users/${request.auth.uid}`).get();
    const caller = callerSnap.val();
    const allowedRoles = ["valet_runner", "master_admin", "group_admin", "developer"];
    if (!caller || !allowedRoles.includes(caller.role)) {
      throw new HttpsError("permission-denied", "Staff access required.");
    }

    const rate = await consumeFixedWindowRateLimit(
      `serverRateLimits/lookupGuestPass/${request.auth.uid}`,
      { maxCount: 30, windowMs: 60 * 1000 }
    );
    if (!rate.allowed) {
      throw new HttpsError(
        "resource-exhausted",
        "Too many pass lookups. Please wait a moment and try again."
      );
    }

    const rawQuery = String(request.data?.codeOrPlate || "").trim().toUpperCase();
    const cleanQuery = normalizeLookupToken(rawQuery);
    if (cleanQuery.length < 3) return { matches: [] };

    const isExplicitVipCode = /^VIP[\s\-–—]*\d+$/i.test(rawQuery);
    const queryDigits = rawQuery.replace(/\D/g, "");
    const isPureDigits = /^\d+$/.test(cleanQuery);
    const codeLookupDigits = (isExplicitVipCode || isPureDigits) ? queryDigits : "";
    const allowPartialPlate = !isExplicitVipCode && cleanQuery.length >= 5;

    let staffVenueId = String(caller.venueId || "");
    if (caller.role === "developer" && request.data?.venueId) {
      staffVenueId = String(request.data.venueId);
    } else if (caller.role === "group_admin" && request.data?.venueId && caller.portfolioId) {
      const reqVenueId = String(request.data.venueId);
      const pSnap = await db.ref(`venues/${reqVenueId}/portfolioId`).get();
      if (pSnap.exists() && pSnap.val() === caller.portfolioId) {
        staffVenueId = reqVenueId;
      }
    }

    const usersSnap = await db.ref("users").get();
    const codeMatches = [];
    const exactPlateMatches = [];
    const partialPlateMatches = [];

    usersSnap.forEach((child) => {
      const uid = child.key;
      const u = child.val();
      if (!u || !u.garage) return;
      const isVip = Boolean(u.isVipMember);

      Object.entries(u.garage).forEach(([carKey, car]) => {
        if (!car || typeof car !== "object") return;
        const rawDigits = String(car.vipCode || u.vipCode || "").replace(/\D/g, "");
        const formattedVip = isVip ? `VIP-${rawDigits}` : rawDigits;
        const plateClean = normalizeLookupToken(car.licensePlate);

        const item = {
          id: car.id || carKey || "",
          make: car.make || "",
          model: car.model || "",
          color: car.color || "",
          licensePlate: car.licensePlate || "",
          rawCode: rawDigits,
          vipCode: formattedVip,
          customerId: uid,
          ownerName: u.name || "Guest",
          phone: u.phone || "",
          isVipMember: isVip
        };

        const matchesPassCode =
          Boolean(rawDigits) &&
          Boolean(codeLookupDigits) &&
          rawDigits === codeLookupDigits;
        const matchesExactPlate = Boolean(plateClean) && plateClean === cleanQuery;

        if (matchesPassCode) {
          codeMatches.push(item);
        } else if (matchesExactPlate) {
          exactPlateMatches.push(item);
        } else if (allowPartialPlate && plateClean && plateClean.includes(cleanQuery)) {
          const rank = plateClean.endsWith(cleanQuery)
            ? 0
            : plateClean.startsWith(cleanQuery)
              ? 1
              : 2;
          partialPlateMatches.push({ item, rank });
        }
      });
    });

    const seenTier1 = new Set();
    const tier1Matches = [];
    [...codeMatches, ...exactPlateMatches].forEach((car) => {
      const dedupeKey = `${car.customerId}::${car.id || car.rawCode || normalizeLookupToken(car.licensePlate)}::${car.make}::${car.model}`;
      if (!seenTier1.has(dedupeKey)) {
        seenTier1.add(dedupeKey);
        tier1Matches.push(car);
      }
    });

    let matches = tier1Matches;
    if (matches.length === 0 && partialPlateMatches.length > 0) {
      partialPlateMatches.sort((a, b) => a.rank - b.rank);
      matches = partialPlateMatches.slice(0, MAX_PARTIAL_PLATE_MATCHES).map((entry) => entry.item);
    }

    if (matches.length === 0) return { matches: [] };

    const results = [];
    for (const car of matches) {
      const rawPlateKey = String(car.licensePlate || "").trim().toUpperCase();
      const targetPlate = normalizeLookupToken(rawPlateKey);

      const queryPromises = [];
      if (rawPlateKey) {
        queryPromises.push(db.ref("tickets").orderByChild("plateKey").equalTo(rawPlateKey).get());
      }
      if (targetPlate && targetPlate !== rawPlateKey) {
        queryPromises.push(db.ref("tickets").orderByChild("plateKey").equalTo(targetPlate).get());
      }
      if (car.customerId) {
        queryPromises.push(db.ref("tickets").orderByChild("customerId").equalTo(car.customerId).get());
      }

      const snaps = await Promise.all(queryPromises);

      let activeHit = null;
      snaps.forEach((snap) => {
        if (!snap || !snap.exists() || activeHit?.isSameVenue) return;
        snap.forEach((tkSnap) => {
          if (activeHit?.isSameVenue) return;
          const tk = tkSnap.val();
          if (!doesTicketMatchCar(tk, car)) return;

          const isSameVenue = tk.venueId === staffVenueId;
          if (!activeHit || isSameVenue) {
            activeHit = {
              isSameVenue,
              spot: isSameVenue ? (tk.parkingSpot || "Draft") : null
            };
          }
        });
      });

      results.push({ ...car, alreadyParked: activeHit });
    }

    return { matches: results };
  }
);

exports.emergencyVerifyTicket = onCall(
  { region: "europe-west1", enforceAppCheck: true },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "Sign in required.");
    }

    const callerSnap = await db.ref(`users/${request.auth.uid}`).get();
    const caller = callerSnap.val();
    const allowedRoles = ["master_admin", "group_admin", "developer"];
    if (!caller || !allowedRoles.includes(caller.role)) {
      throw new HttpsError("permission-denied", "Manager access required.");
    }

    const ticketId = String(request.data?.ticketId || "").trim();
    const action = String(request.data?.action || "hint");
    if (!ticketId || !SAFE_TICKET_ID_RE.test(ticketId)) {
      throw new HttpsError("invalid-argument", "Missing or invalid ticket ID.");
    }

    const ticketSnap = await db.ref(`tickets/${ticketId}`).get();
    if (!ticketSnap.exists()) {
      throw new HttpsError("not-found", "Ticket not found.");
    }
    const ticket = ticketSnap.val();

    if (caller.role === "master_admin" && caller.venueId !== ticket.venueId) {
      throw new HttpsError("permission-denied", "Wrong venue.");
    }
    if (caller.role === "group_admin") {
      const pSnap = await db.ref(`venues/${ticket.venueId}/portfolioId`).get();
      if (!caller.portfolioId || !pSnap.exists() || pSnap.val() !== caller.portfolioId) {
        throw new HttpsError("permission-denied", "Wrong portfolio.");
      }
    }

    // Look up ONLY the explicitly bound customerId (never scan /users by license plate)
    let guestUser = null;
    if (ticket.customerId && SAFE_UID_RE.test(String(ticket.customerId))) {
      const gSnap = await db.ref(`users/${ticket.customerId}`).get();
      if (gSnap.exists()) guestUser = gSnap.val();
    }

    const rawPhoneDigits = String(guestUser?.phone || ticket.guestPhone || "").replace(/\D/g, "");
    const hasPhoneCheck = rawPhoneDigits.length >= 4;
    const expectedLast4 = hasPhoneCheck ? rawPhoneDigits.slice(-4) : "";
    const maskedPhone = hasPhoneCheck
      ? `+${rawPhoneDigits.slice(0, Math.min(3, rawPhoneDigits.length - 4))} ••• ••••`
      : "No phone on file";
    const expectedEmail = String(guestUser?.email || "").trim().toLowerCase();
    const expectedPlate = normalizeLookupToken(ticket.vehicle?.licensePlate || ticket.plateKey);
    const hasPlateCheck = !hasPhoneCheck && !expectedEmail && Boolean(expectedPlate);
    const guestName = guestUser?.name || ticket.guestName || "Registered Guest";

    if (action === "hint") {
      return {
        guestName,
        hasPhoneCheck,
        maskedPhone,
        hasEmailCheck: Boolean(expectedEmail),
        hasPlateCheck
      };
    }

    if (action !== "verify") {
      throw new HttpsError("invalid-argument", "Invalid action.");
    }

    const ticketLockPath = `serverRateLimits/emergencyVerify/ticket_${ticketId}`;
    const uidLockPath = `serverRateLimits/emergencyVerify/uid_${request.auth.uid}`;
    const [ticketLocked, uidLocked] = await Promise.all([
      isRateLimitLocked(ticketLockPath),
      isRateLimitLocked(uidLockPath)
    ]);
    if (ticketLocked || uidLocked) {
      throw new HttpsError(
        "resource-exhausted",
        "Too many failed verification attempts. Locked for 15 minutes."
      );
    }

    const recordVerifyFailure = async (failureReason) => {
      const lockOpts = { maxFailures: 5, lockoutMs: 15 * 60 * 1000 };
      const [tRes, uRes] = await Promise.all([
        recordFailureLockout(ticketLockPath, lockOpts),
        recordFailureLockout(uidLockPath, lockOpts)
      ]);
      if (tRes.newlyLocked || uRes.newlyLocked) {
        await writeAuditLog("emergency_verify_locked", {
          ticketId,
          venueId: ticket.venueId || null,
          actorUid: request.auth.uid,
          actorRole: caller.role,
          actorLabel: String(caller.name || caller.email || request.auth.uid).slice(0, 80),
          failureReason,
          ticketFailures: tRes.failCount,
          uidFailures: uRes.failCount
        });
      }
    };

    if (!request.data?.idChecked) {
      throw new HttpsError("invalid-argument", "Confirm physical Government ID / Driver’s License first.");
    }

    let verificationMethod = "";
    if (hasPhoneCheck) {
      if (String(request.data?.phoneLast4 || "").trim() !== expectedLast4) {
        await recordVerifyFailure("phone_last4_mismatch");
        throw new HttpsError("invalid-argument", "Last 4 digits of registered phone do not match.");
      }
      verificationMethod = "phone_last4_and_id";
    } else if (expectedEmail) {
      if (String(request.data?.email || "").trim().toLowerCase() !== expectedEmail) {
        await recordVerifyFailure("email_mismatch");
        throw new HttpsError("invalid-argument", "Registered account email does not match.");
      }
      verificationMethod = "email_and_id";
    } else if (expectedPlate) {
      const suppliedPlate = normalizeLookupToken(request.data?.licensePlate);
      if (!suppliedPlate || suppliedPlate !== expectedPlate) {
        await recordVerifyFailure("license_plate_mismatch");
        throw new HttpsError("invalid-argument", "Vehicle license plate does not match.");
      }
      verificationMethod = "plate_and_id";
    } else {
      throw new HttpsError(
        "failed-precondition",
        "Ticket has no verifiable phone, email, or license plate on file."
      );
    }

    const pinSnap = await db.ref(`venueSecrets/${ticket.venueId}/managerPin`).get();
    const hasCustomPin = pinSnap.exists() && /^\d{6}$/.test(String(pinSnap.val()));
    const expectedManagerPin = hasCustomPin ? String(pinSnap.val()) : "123456";
    const usedDefaultPin = !hasCustomPin || expectedManagerPin === "123456";

    if (usedDefaultPin) {
      console.warn(
        `[SECURITY] Venue ${ticket.venueId} is using default Manager PIN fallback ("123456") in emergencyVerifyTicket.`
      );
    }

    if (String(request.data?.managerPin || "").trim() !== expectedManagerPin) {
      await recordVerifyFailure("manager_pin_mismatch");
      throw new HttpsError("permission-denied", "Incorrect 6-digit Manager PIN.");
    }

    await Promise.all([
      clearFailureLockout(ticketLockPath),
      clearFailureLockout(uidLockPath)
    ]);

    const activeHandoverPin = ticket.handoverPin || String(crypto.randomInt(1000, 10000));
    const verifiedByLabel = String(caller.name || caller.email || request.auth.uid).slice(0, 80);
    const verifiedAt = Date.now();

    await db.ref(`tickets/${ticketId}`).update({
      handoverPin: activeHandoverPin,
      emergencyVerification: {
        verifiedAt,
        verifiedByUid: request.auth.uid,
        verifiedBy: verifiedByLabel,
        method: verificationMethod,
        reason: "dead_battery_or_lost_device"
      }
    });

    await writeAuditLog("emergency_verify_success", {
      ticketId,
      venueId: ticket.venueId || null,
      actorUid: request.auth.uid,
      actorRole: caller.role,
      actorLabel: verifiedByLabel,
      method: verificationMethod,
      usedDefaultPin
    });

    return { handoverPin: activeHandoverPin };
  }
);

const APP_BASE_URL = "https://tapbring.com";

function extractTokensFromMap(tokenMap, basePath) {
  if (!tokenMap || typeof tokenMap !== "object") return [];
  return Object.entries(tokenMap)
    .filter(([, entry]) => entry && typeof entry.token === "string" && entry.token.length > 20)
    .map(([key, entry]) => ({
      token: entry.token,
      dbPath: `${basePath}/${key}`
    }));
}

async function sendToTargets(targets, { title, body, link, tag, ticketId, targetRole }) {
  const uniqueMap = new Map();
  targets.forEach((t) => {
    if (!uniqueMap.has(t.token)) uniqueMap.set(t.token, t);
  });
  const list = Array.from(uniqueMap.values());
  if (list.length === 0) return;

  const response = await messaging.sendEachForMulticast({
    tokens: list.map((t) => t.token),
    notification: { title, body },
    data: {
      title: String(title || ""),
      body: String(body || ""),
      link: String(link || ""),
      tag: String(tag || "tapbring-alert"),
      ticketId: ticketId ? String(ticketId) : "",
      targetRole: targetRole ? String(targetRole) : ""
    },
    webpush: {
      headers: { Urgency: "high" },
      notification: {
        title,
        body,
        icon: `${APP_BASE_URL}/icon-192.png`,
        badge: `${APP_BASE_URL}/icon-192.png`,
        vibrate: [120, 60, 120],
        tag: tag || "tapbring-alert",
        renotify: true
      },
      fcmOptions: { link }
    },
    android: {
      priority: "high",
      notification: { sound: "default", channelId: "tapbring_alerts" }
    },
    apns: {
      headers: { "apns-priority": "10" },
      payload: { aps: { sound: "default" } }
    }
  });

  console.log(
    `FCM multicast [${tag || "alert"}] role=${targetRole || "any"}: ${response.successCount}/${list.length} succeeded, ${response.failureCount} failed`
  );

  const cleanupPromises = [];
  response.responses.forEach((res, idx) => {
    if (!res.success) {
      console.error("FCM send error:", res.error?.code, res.error?.message, "path:", list[idx].dbPath);
      const code = res.error?.code || "";
      if (
        code === "messaging/registration-token-not-registered" ||
        code === "messaging/invalid-registration-token"
      ) {
        cleanupPromises.push(db.ref(list[idx].dbPath).remove().catch(() => { }));
      }
    }
  });
  if (cleanupPromises.length > 0) {
    await Promise.all(cleanupPromises);
  }
}

async function getCustomerTargets(ticketId, ticket) {
  const targets = [
    ...extractTokensFromMap(ticket.guestFcmTokens, `tickets/${ticketId}/guestFcmTokens`)
  ];

  const customerUid = String(ticket.customerId || "").trim();
  if (customerUid && SAFE_UID_RE.test(customerUid)) {
    const tokensSnap = await db.ref(`users/${customerUid}/fcmTokens`).once("value");
    if (tokensSnap.exists()) {
      targets.push(...extractTokensFromMap(tokensSnap.val(), `users/${customerUid}/fcmTokens`));
    }
  }

  return targets;
}

function getStaffTargets(venueId, roles, usersObj, venuePortfolioId = "") {
  const targets = [];
  Object.entries(usersObj).forEach(([uid, u]) => {
    if (!u) return;
    const matchesVenue = u.venueId === venueId && roles.includes(u.role);
    const matchesGroupAdmin =
      roles.includes("master_admin") &&
      u.role === "group_admin" &&
      venuePortfolioId &&
      u.portfolioId === venuePortfolioId;
    if (matchesVenue || matchesGroupAdmin) {
      targets.push(...extractTokensFromMap(u.fcmTokens, `users/${uid}/fcmTokens`));
    }
  });
  return targets;
}

exports.onTicketPushNotify = onValueWritten(
  {
    ref: "/tickets/{ticketId}",
    instance: "valet-system-ef398-default-rtdb",
    region: "europe-west1"
  },
  async (event) => {
    const before = event.data.before.val() || null;
    const after = event.data.after.val() || null;
    const ticketId = event.params.ticketId;

    // A. Keep public /venueStats/{venueId}/occupiedCount in sync (runs even on delete)
    const affectedVenueId = after?.venueId || before?.venueId;
    if (affectedVenueId) {
      const prevActive = Boolean(before && before.status !== "retrieved");
      const nextActive = Boolean(after && after.status !== "retrieved");
      if (prevActive !== nextActive) {
        const venueTicketsSnap = await db
          .ref("tickets")
          .orderByChild("venueId")
          .equalTo(affectedVenueId)
          .once("value");
        let occupiedCount = 0;
        if (venueTicketsSnap.exists()) {
          Object.values(venueTicketsSnap.val()).forEach((tk) => {
            if (tk && tk.status !== "retrieved") occupiedCount += 1;
          });
        }
        await db.ref(`venueStats/${affectedVenueId}/occupiedCount`).set(occupiedCount);
      }
    }

    if (!after) return; // Deleted ticket

    let usersObj = null;
    const loadUsers = async () => {
      if (!usersObj) {
        const snap = await db.ref("users").once("value");
        usersObj = snap.val() || {};
      }
      return usersObj;
    };

    const carLabel = `${after.vehicle?.make || "Vehicle"} ${after.vehicle?.model || ""} (${after.vehicle?.licensePlate || ""})`.replace(/\s+/g, " ").trim();
    const ticketLink = `${APP_BASE_URL}/?ticket=${ticketId}`;
    const staffLink = `${APP_BASE_URL}/?mode=app`;

    const customerMessages = [];
    const valetMessages = [];
    const washMessages = [];

    const prevStatus = before?.status || null;
    const nextStatus = after.status || null;

    // 1. Vehicle Parked
    if (nextStatus === "parked" && prevStatus !== "parked") {
      customerMessages.push({
        title: "Vehicle Safely Parked",
        body: `${carLabel} is secured in Spot ${after.parkingSpot || "-"}.`,
        tag: `parked-${ticketId}`
      });
    }

    // 2. Vehicle Status Transitions
    if (before && nextStatus !== prevStatus) {
      if (nextStatus === "requested") {
        const vipTag = after.isVipMember ? "VIP PRIORITY #1 • " : "";
        const hookText = after.keyHook ? ` • Hook #${after.keyHook}` : "";
        const climateText =
          after.cabinClimate === "cool"
            ? " • AC Cool"
            : after.cabinClimate === "warm"
              ? " • Heat Warm"
              : "";

        valetMessages.push({
          title: `${vipTag}Vehicle Retrieval Requested`,
          body: `Bring ${carLabel} from Spot ${after.parkingSpot || "-"}${hookText}${climateText} to ${after.returnLocation || "Main Entrance"}.`,
          tag: `req-${ticketId}`
        });
      } else if (nextStatus === "incoming") {
        customerMessages.push({
          title: "Car On The Way",
          body: `Your valet is bringing ${carLabel} to ${after.returnLocation || "the entrance"}.`,
          tag: `inc-${ticketId}`
        });
      } else if (nextStatus === "ready") {
        customerMessages.push({
          title: "Car Ready at Door",
          body: `${carLabel} is waiting at ${after.returnLocation || "the entrance"}. Share your 4-digit PIN to collect keys.`,
          tag: `ready-${ticketId}`
        });
      } else if (nextStatus === "retrieved") {
        customerMessages.push({
          title: "Vehicle Delivered",
          body: `Thank you for using Tapbring! We hope you enjoyed your visit.`,
          tag: `done-${ticketId}`
        });
      }
    }

    // 3. Car Wash Pipeline
    if (before && after.washStatus !== before.washStatus) {
      if (after.washStatus === "queued") {
        washMessages.push({
          title: "New Car Wash Ordered",
          body: `${carLabel} in Spot ${after.parkingSpot || "-"}${after.keyHook ? ` (Hook #${after.keyHook})` : ""} is queued for washing.`,
          tag: `wash-q-${ticketId}`
        });
      } else if (after.washStatus === "washing") {
        customerMessages.push({
          title: "Washing In Progress",
          body: `The detail team has started washing your ${carLabel}.`,
          tag: `wash-w-${ticketId}`
        });
      } else if (after.washStatus === "completed") {
        customerMessages.push({
          title: "Car Wash Complete",
          body: `Your ${carLabel} is spotless and ready.`,
          tag: `wash-c-${ticketId}`
        });
      }
    }

    // 4. EV Charging Pipeline
    if (before && after.evStatus !== before.evStatus) {
      if (after.evStatus === "queued") {
        valetMessages.push({
          title: "EV Charging Ordered",
          body: `${carLabel} in Spot ${after.parkingSpot || "-"} requested an EV top-up.`,
          tag: `ev-q-${ticketId}`
        });
      } else if (after.evStatus === "charging") {
        customerMessages.push({
          title: "EV Charging Started",
          body: `Your ${carLabel} is plugged in and charging.`,
          tag: `ev-c-${ticketId}`
        });
      } else if (after.evStatus === "completed") {
        customerMessages.push({
          title: "EV Charge Complete",
          body: `Your ${carLabel} has finished charging.`,
          tag: `ev-d-${ticketId}`
        });
      }
    }

    // 5. Restaurant Bill-Sync Pre-Stage
    if (before && after.billSyncStatus === "prestage_requested" && before.billSyncStatus !== "prestage_requested") {
      const tableText = after.tableNumber ? ` (Table ${after.tableNumber})` : "";
      const hookText = after.keyHook ? ` • Hook #${after.keyHook}` : "";
      valetMessages.push({
        title: "Check Requested — Pre-Stage Car",
        body: `${carLabel}${tableText} in Spot ${after.parkingSpot || "-"}${hookText} is paying the bill. Pull forward!`,
        tag: `bill-${ticketId}`
      });
    }

    // 6. Gratuity Logged
    if (before && !before.tippedAmount && after.tippedAmount) {
      valetMessages.push({
        title: "Valet Tip Received",
        body: `Guest left a tip for ${carLabel}. Added to today's manager payout.`,
        tag: `tip-${ticketId}`
      });
    }

    if (customerMessages.length === 0 && valetMessages.length === 0 && washMessages.length === 0) {
      return;
    }

    const tasks = [];

    if (customerMessages.length > 0) {
      const customerTargets = await getCustomerTargets(ticketId, after);
      customerMessages.forEach((msg) => {
        tasks.push(sendToTargets(customerTargets, { ...msg, link: ticketLink, ticketId, targetRole: "customer" }));
      });
    }

    if ((valetMessages.length > 0 || washMessages.length > 0) && after.venueId) {
      const allUsers = await loadUsers();

      if (valetMessages.length > 0) {
        const portfolioSnap = await db.ref(`venues/${after.venueId}/portfolioId`).once("value");
        const venuePortfolioId = portfolioSnap.exists() ? String(portfolioSnap.val()) : "";
        const valetTargets = getStaffTargets(after.venueId, ["valet_runner", "master_admin"], allUsers, venuePortfolioId);
        valetMessages.forEach((msg) => {
          tasks.push(sendToTargets(valetTargets, { ...msg, link: staffLink, ticketId, targetRole: "staff" }));
        });
      }

      if (washMessages.length > 0) {
        const washTargets = getStaffTargets(after.venueId, ["wash_team"], allUsers);
        washMessages.forEach((msg) => {
          tasks.push(sendToTargets(washTargets, { ...msg, link: staffLink, ticketId, targetRole: "staff" }));
        });
      }
    }

    await Promise.all(tasks);
  }
);

exports.onUserTokenSaved = onValueWritten(
  {
    ref: "/users/{uid}/fcmTokens/{tokenKey}",
    instance: "valet-system-ef398-default-rtdb",
    region: "europe-west1"
  },
  async (event) => {
    const after = event.data.after.val();
    const tokenValue = typeof after?.token === "string" ? after.token : "";
    if (tokenValue.length < 20) return;

    const ownerUid = event.params.uid;

    const usersSnap = await db.ref("users").once("value");
    if (!usersSnap.exists()) return;

    const removals = [];
    Object.entries(usersSnap.val()).forEach(([otherUid, u]) => {
      if (otherUid === ownerUid || !u?.fcmTokens) return;
      Object.entries(u.fcmTokens).forEach(([otherKey, entry]) => {
        if (typeof entry?.token === "string" && entry.token === tokenValue) {
          removals.push(
            db.ref(`users/${otherUid}/fcmTokens/${otherKey}`).remove().catch(() => { })
          );
        }
      });
    });

    if (removals.length > 0) {
      await Promise.all(removals);
    }
  }
);

function escapeHtml(str = "") {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getDeveloperTargets(usersObj) {
  const targets = [];
  Object.entries(usersObj || {}).forEach(([uid, u]) => {
    if (u && u.role === "developer") {
      targets.push(...extractTokensFromMap(u.fcmTokens, `users/${uid}/fcmTokens`));
    }
  });
  return targets;
}

async function sendLeadAlertEmail(app) {
  const apiKey = resendApiKey.value();
  if (!apiKey) {
    console.warn("RESEND_API_KEY is not configured; skipping email alert.");
    return;
  }

  const recipients = getLeadAlertEmails();
  if (recipients.length === 0) {
    console.warn("LEAD_ALERT_EMAILS param is empty or invalid; skipping email alert.");
    return;
  }

  const venueName = escapeHtml(app.venueName || "New Property");
  const venueType = escapeHtml(app.venueType || "Hospitality Property");
  const contactName = escapeHtml(app.contactName || "-");
  const email = escapeHtml(app.email || "-");
  const phone = escapeHtml(app.phone || "-");
  const cityCountry = escapeHtml(app.cityCountry || "Not specified");
  const dailyVolume = escapeHtml(app.dailyVolume || "Not specified");
  const planLabel = escapeHtml(app.planName || app.planId || "Signature");
  const notes = escapeHtml(app.notes || "No additional notes provided.");
  const cleanWa = String(app.phone || "").replace(/[^\d]/g, "");
  const hqUrl = `${APP_BASE_URL}/?mode=app&tab=applications`;
  const submittedAt = new Date(app.createdAt || Date.now()).toUTCString();

  const html = `
  <!DOCTYPE html>
  <html>
  <body style="margin:0;padding:0;background-color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f1f5f9;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background-color:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e2e8f0;">
            
            <!-- Emerald Top Accent Bar -->
            <tr>
              <td style="height:4px;background-color:#10b981;font-size:0;line-height:0;">&nbsp;</td>
            </tr>

            <!-- Header -->
            <tr>
              <td style="background-color:#0f172a;padding:28px 32px;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                  <tr>
                    <td style="font-size:11px;font-weight:800;letter-spacing:1.6px;text-transform:uppercase;color:#34d399;padding-bottom:8px;">
                      TAPBRING &bull; NEW PARTNER APPLICATION
                    </td>
                  </tr>
                  <tr>
                    <td style="font-size:24px;font-weight:800;color:#ffffff;line-height:1.25;padding-bottom:10px;">
                      ${venueName}
                    </td>
                  </tr>
                  <tr>
                    <td>
                      <span style="display:inline-block;background-color:#1e293b;color:#e2e8f0;border:1px solid #334155;font-size:12px;font-weight:700;padding:5px 10px;border-radius:6px;margin-right:6px;">
                        ${venueType}
                      </span>
                      <span style="display:inline-block;background-color:#065f46;color:#d1fae5;font-size:12px;font-weight:700;padding:5px 10px;border-radius:6px;">
                        Plan: ${planLabel}
                      </span>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>

            <!-- Details Table -->
            <tr>
              <td style="padding:28px 32px 12px 32px;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">
                  <tr>
                    <td style="padding:11px 0;border-bottom:1px solid #f1f5f9;font-size:13px;color:#64748b;width:150px;font-weight:600;">Contact Name</td>
                    <td style="padding:11px 0;border-bottom:1px solid #f1f5f9;font-size:14px;color:#0f172a;font-weight:700;">${contactName}</td>
                  </tr>
                  <tr>
                    <td style="padding:11px 0;border-bottom:1px solid #f1f5f9;font-size:13px;color:#64748b;font-weight:600;">Work Email</td>
                    <td style="padding:11px 0;border-bottom:1px solid #f1f5f9;font-size:14px;font-weight:700;">
                      <a href="mailto:${email}" style="color:#0284c7;text-decoration:none;">${email}</a>
                    </td>
                  </tr>
                  <tr>
                    <td style="padding:11px 0;border-bottom:1px solid #f1f5f9;font-size:13px;color:#64748b;font-weight:600;">Phone / WhatsApp</td>
                    <td style="padding:11px 0;border-bottom:1px solid #f1f5f9;font-size:14px;color:#0f172a;font-weight:700;">${phone}</td>
                  </tr>
                  <tr>
                    <td style="padding:11px 0;border-bottom:1px solid #f1f5f9;font-size:13px;color:#64748b;font-weight:600;">Location</td>
                    <td style="padding:11px 0;border-bottom:1px solid #f1f5f9;font-size:14px;color:#0f172a;font-weight:600;">${cityCountry}</td>
                  </tr>
                  <tr>
                    <td style="padding:11px 0;border-bottom:1px solid #f1f5f9;font-size:13px;color:#64748b;font-weight:600;">Daily Volume</td>
                    <td style="padding:11px 0;border-bottom:1px solid #f1f5f9;font-size:14px;color:#0f172a;font-weight:600;">${dailyVolume}</td>
                  </tr>
                </table>
              </td>
            </tr>

            <!-- Property Notes -->
            <tr>
              <td style="padding:8px 32px 24px 32px;">
                <div style="background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:14px 16px;">
                  <div style="font-size:11px;font-weight:800;letter-spacing:0.8px;text-transform:uppercase;color:#64748b;margin-bottom:6px;">Property Notes</div>
                  <div style="font-size:14px;color:#334155;line-height:1.5;">${notes}</div>
                </div>
              </td>
            </tr>

            <!-- Action Buttons (Outlook-safe table layout) -->
            <tr>
              <td style="padding:0 32px 30px 32px;">
                <table role="presentation" cellpadding="0" cellspacing="0">
                  <tr>
                    <td style="padding-right:10px;padding-bottom:10px;">
                      <a href="${hqUrl}" style="display:inline-block;background-color:#10b981;color:#ffffff;font-size:13px;font-weight:700;text-decoration:none;padding:12px 20px;border-radius:8px;">
                        Open in Developer HQ
                      </a>
                    </td>
                    ${cleanWa ? `
                    <td style="padding-right:10px;padding-bottom:10px;">
                      <a href="https://wa.me/${cleanWa}" style="display:inline-block;background-color:#0f172a;color:#ffffff;font-size:13px;font-weight:700;text-decoration:none;padding:12px 18px;border-radius:8px;">
                        WhatsApp
                      </a>
                    </td>` : ""}
                    <td style="padding-bottom:10px;">
                      <a href="mailto:${email}?subject=${encodeURIComponent(`Tapbring Private Demo — ${app.venueName || "Your Property"}`)}" style="display:inline-block;background-color:#ffffff;color:#0f172a;border:1px solid #cbd5e1;font-size:13px;font-weight:700;text-decoration:none;padding:11px 18px;border-radius:8px;">
                        Reply by Email
                      </a>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>

            <!-- Footer -->
            <tr>
              <td style="background-color:#f8fafc;border-top:1px solid #e2e8f0;padding:16px 32px;font-size:12px;color:#94a3b8;">
                Submitted via tapbring.com &bull; ${submittedAt}
              </td>
            </tr>

          </table>
        </td>
      </tr>
    </table>
  </body>
  </html>`;

  const rawReplyTo = String(app.email || "").trim();
  const validReplyTo = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawReplyTo) ? rawReplyTo : undefined;
  const safeSubjectVenue = stripControlChars(app.venueName || "Property").slice(0, 120);
  const safeSubjectPlan = stripControlChars(app.planName || app.planId || "Signature").slice(0, 40);

  const payload = {
    from: LEAD_FROM_EMAIL,
    to: recipients,
    subject: `New Tapbring Lead: ${safeSubjectVenue} (${safeSubjectPlan})`,
    html
  };
  if (validReplyTo) {
    payload.reply_to = validReplyTo;
  }

  const resp = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(payload)
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => "");
    console.error("Resend lead email failed:", resp.status, errText);
    return;
  }

  const respData = await resp.json().catch(() => ({}));
  console.log("Resend lead email sent:", respData?.id || "ok");
}

exports.submitPartnerApplication = onCall(
  { region: "europe-west1", enforceAppCheck: true },
  async (request) => {
    const data = request.data && typeof request.data === "object" ? request.data : {};

    const venueName = stripControlChars(data.venueName).slice(0, 120);
    const venueType = stripControlChars(data.venueType || "Hospitality Property").slice(0, 80);
    const contactName = stripControlChars(data.contactName).slice(0, 100);
    const email = stripControlChars(data.email).toLowerCase().slice(0, 150);
    const phone = stripControlChars(data.phone).slice(0, 40);
    const cityCountry = stripControlChars(data.cityCountry).slice(0, 120);
    const dailyVolume = stripControlChars(data.dailyVolume).slice(0, 60);
    const planId = String(data.planId || "signature").trim().toLowerCase();
    const notes = String(data.notes || "").replace(/\x00/g, "").trim().slice(0, 1000);

    if (venueName.length < 2 || venueType.length < 2 || contactName.length < 2) {
      throw new HttpsError("invalid-argument", "Please complete all required property and contact fields.");
    }
    if (email.length < 5 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new HttpsError("invalid-argument", "Please enter a valid work email address.");
    }
    if (phone.length < 5 || phone.replace(/\D/g, "").length < 5) {
      throw new HttpsError("invalid-argument", "Please enter a valid phone or WhatsApp number.");
    }
    if (!ALLOWED_PLAN_IDS.has(planId)) {
      throw new HttpsError("invalid-argument", "Invalid plan selection.");
    }

    const clientIp = getClientIp(request);
    const ipHash = sha256Key(`ip:${clientIp}`);
    const emailHash = sha256Key(`email:${email}`);
    const rateOpts = { maxCount: 3, windowMs: 60 * 60 * 1000 };

    const [ipRate, emailRate] = await Promise.all([
      consumeFixedWindowRateLimit(`serverRateLimits/partnerApplications/ip/${ipHash}`, rateOpts),
      consumeFixedWindowRateLimit(`serverRateLimits/partnerApplications/email/${emailHash}`, rateOpts)
    ]);

    if (!ipRate.allowed || !emailRate.allowed) {
      throw new HttpsError(
        "resource-exhausted",
        "Too many inquiries submitted recently. Please try again in an hour."
      );
    }

    const newRef = db.ref("partnerApplications").push();
    const appRecord = {
      id: newRef.key,
      status: "new",
      venueName,
      venueType,
      contactName,
      email,
      phone,
      cityCountry,
      dailyVolume,
      planId,
      planName: PLAN_NAMES_BY_ID[planId] || "Signature",
      notes,
      source: "tapbring.com",
      createdAt: Date.now(),
      _serverVerified: true
    };

    await newRef.set(appRecord);
    return { ok: true, id: newRef.key };
  }
);

exports.onPartnerApplicationCreated = onValueCreated(
  {
    ref: "/partnerApplications/{appId}",
    instance: "valet-system-ef398-default-rtdb",
    region: "europe-west1",
    secrets: [resendApiKey]
  },
  async (event) => {
    const app = event.data.val();
    const appId = event.params.appId;
    if (!app) return;

    if (app._serverVerified !== true) {
      console.warn(`Ignoring unverified direct RTDB partnerApplications write (${appId}) for alerts.`);
      return;
    }

    const tasks = [];

    // 1. Always-On Phone Push to all Developer HQ devices
    tasks.push(
      (async () => {
        const usersSnap = await db.ref("users").once("value");
        const devTargets = getDeveloperTargets(usersSnap.val() || {});
        if (devTargets.length === 0) return;

        await sendToTargets(devTargets, {
          title: `New Lead: ${stripControlChars(app.venueName || "Property").slice(0, 80)}`,
          body: `${stripControlChars(app.contactName || "Contact").slice(0, 60)} • ${stripControlChars(app.planName || app.planId || "Signature").slice(0, 40)}${app.cityCountry ? ` • ${stripControlChars(app.cityCountry).slice(0, 60)}` : ""}`,
          link: `${APP_BASE_URL}/?mode=app&tab=applications`,
          tag: `lead-${appId}`,
          ticketId: "",
          targetRole: "developer"
        });
      })().catch((err) => console.error("Developer push alert error:", err))
    );

    // 2. Instant HTML Email Alert to configured lead recipients
    tasks.push(
      sendLeadAlertEmail(app).catch((err) => console.error("Lead email alert error:", err))
    );

    await Promise.all(tasks);
  }
);

exports.deleteUserAccount = onCall(
  { region: "europe-west1", enforceAppCheck: true },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "Sign in required.");
    }

    const callerSnap = await db.ref(`users/${request.auth.uid}`).get();
    const caller = callerSnap.val();
    if (!caller || caller.role !== "developer") {
      throw new HttpsError("permission-denied", "Developer access required.");
    }

    const targetUid = String(request.data?.uid || "").trim();
    if (!targetUid || !SAFE_UID_RE.test(targetUid)) {
      throw new HttpsError("invalid-argument", "Invalid target user ID.");
    }
    if (targetUid === request.auth.uid) {
      throw new HttpsError("failed-precondition", "You cannot delete your own developer account.");
    }

    const targetSnap = await db.ref(`users/${targetUid}`).get();
    const targetData = targetSnap.exists() ? targetSnap.val() : null;
    if (targetData?.role === "developer") {
      throw new HttpsError("permission-denied", "Cannot delete another developer account via this endpoint.");
    }

    let authDeleted = false;
    try {
      await admin.auth().revokeRefreshTokens(targetUid);
    } catch (err) {
      if (err?.code !== "auth/user-not-found") {
        throw new HttpsError("internal", "Failed to revoke user sessions.");
      }
    }

    try {
      await admin.auth().deleteUser(targetUid);
      authDeleted = true;
    } catch (err) {
      if (err?.code !== "auth/user-not-found") {
        throw new HttpsError("internal", "Failed to delete Firebase Auth account.");
      }
    }

    await db.ref(`users/${targetUid}`).remove();

    await writeAuditLog("user_deleted", {
      actorUid: request.auth.uid,
      actorLabel: String(caller.name || caller.email || request.auth.uid).slice(0, 80),
      targetUid,
      targetRole: targetData?.role || null,
      targetEmail: targetData?.email || null,
      targetVenueId: targetData?.venueId || null,
      authDeleted
    });

    return { ok: true, uid: targetUid, authDeleted };
  }
);

function buildClaimsFromUser(userObj) {
  return {
    role: typeof userObj?.role === "string" && userObj.role ? userObj.role : "customer",
    venueId: typeof userObj?.venueId === "string" && userObj.venueId ? userObj.venueId : null,
    portfolioId: typeof userObj?.portfolioId === "string" && userObj.portfolioId ? userObj.portfolioId : null
  };
}

exports.onUserRoleWrittenSyncClaims = onValueWritten(
  {
    ref: "/users/{uid}",
    instance: "valet-system-ef398-default-rtdb",
    region: "europe-west1"
  },
  async (event) => {
    const uid = String(event.params.uid || "").trim();
    if (!SAFE_UID_RE.test(uid)) return;

    const before = event.data.before.val() || null;
    const after = event.data.after.val() || null;

    // Deleted profile: clear Auth custom claims if user still exists
    if (!after) {
      try {
        await admin.auth().setCustomUserClaims(uid, {});
      } catch (err) {
        if (err?.code !== "auth/user-not-found") {
          console.error(`Failed clearing custom claims for ${uid}:`, err?.message || err);
        }
      }
      return;
    }

    const nextClaims = buildClaimsFromUser(after);

    if (!before) {
      // Brand-new user profile created: sync initial claims + write server audit log
      try {
        await admin.auth().setCustomUserClaims(uid, nextClaims);
      } catch (err) {
        if (err?.code !== "auth/user-not-found") {
          console.error(`Failed setting initial custom claims for ${uid}:`, err?.message || err);
        }
      }
      await writeAuditLog("user_created", {
        targetUid: uid,
        targetRole: nextClaims.role,
        targetEmail: typeof after.email === "string" ? after.email : null,
        venueId: nextClaims.venueId,
        portfolioId: nextClaims.portfolioId
      });
      return;
    }

    const prevClaims = buildClaimsFromUser(before);
    const claimsChanged =
      prevClaims.role !== nextClaims.role ||
      prevClaims.venueId !== nextClaims.venueId ||
      prevClaims.portfolioId !== nextClaims.portfolioId;

    if (!claimsChanged) return;

    try {
      await admin.auth().setCustomUserClaims(uid, nextClaims);
    } catch (err) {
      if (err?.code !== "auth/user-not-found") {
        console.error(`Failed updating custom claims for ${uid}:`, err?.message || err);
      }
    }

    await writeAuditLog("user_role_changed", {
      targetUid: uid,
      targetEmail: typeof after.email === "string" ? after.email : null,
      prevRole: prevClaims.role,
      nextRole: nextClaims.role,
      prevVenueId: prevClaims.venueId,
      nextVenueId: nextClaims.venueId,
      prevPortfolioId: prevClaims.portfolioId,
      nextPortfolioId: nextClaims.portfolioId
    });
  }
);

exports.backfillStaffClaims = onCall(
  { region: "europe-west1", enforceAppCheck: true },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "Sign in required.");
    }
    const callerSnap = await db.ref(`users/${request.auth.uid}`).get();
    const caller = callerSnap.val();
    if (!caller || caller.role !== "developer") {
      throw new HttpsError("permission-denied", "Developer access required.");
    }

    const usersSnap = await db.ref("users").get();
    if (!usersSnap.exists()) {
      return { total: 0, updated: 0, missingAuth: 0, failed: 0 };
    }

    const entries = Object.entries(usersSnap.val());
    let updated = 0;
    let missingAuth = 0;
    let failed = 0;

    for (const [uid, userObj] of entries) {
      if (!SAFE_UID_RE.test(uid) || !userObj || typeof userObj !== "object") continue;
      const claims = buildClaimsFromUser(userObj);
      try {
        await admin.auth().setCustomUserClaims(uid, claims);
        updated += 1;
      } catch (err) {
        if (err?.code === "auth/user-not-found") {
          missingAuth += 1;
        } else {
          failed += 1;
          console.error(`Backfill claim error for ${uid}:`, err?.message || err);
        }
      }
    }

    await writeAuditLog("claims_backfill_completed", {
      actorUid: request.auth.uid,
      total: entries.length,
      updated,
      missingAuth,
      failed
    });

    return { total: entries.length, updated, missingAuth, failed };
  }
);

const STORAGE_BUCKET_NAME = "valet-system-ef398.firebasestorage.app";

exports.onTicketDeletedCleanupPhotos = onValueDeleted(
  {
    ref: "/tickets/{ticketId}",
    instance: "valet-system-ef398-default-rtdb",
    region: "europe-west1"
  },
  async (event) => {
    const ticketVal = event.data.val();
    const ticketId = String(event.params.ticketId || "").trim();

    if (!ticketVal || !ticketVal.damagePhotos || typeof ticketVal.damagePhotos !== "object") {
      return;
    }

    const photoValues = Object.values(ticketVal.damagePhotos);
    const hasStorageHttpUrl = photoValues.some(
      (val) => typeof val === "string" && /^https?:\/\//i.test(val.trim())
    );
    if (!hasStorageHttpUrl) {
      return;
    }

    const venueId = String(ticketVal.venueId || "").trim();
    if (!SAFE_VENUE_ID_RE.test(venueId) || !SAFE_TICKET_ID_RE.test(ticketId)) {
      console.warn("Skipping photo cleanup due to invalid venueId/ticketId:", { venueId, ticketId });
      return;
    }

    const prefix = `arrival-photos/${venueId}/${ticketId}/`;
    try {
      await admin.storage().bucket(STORAGE_BUCKET_NAME).deleteFiles({
        prefix,
        force: true
      });
    } catch (err) {
      const statusCode = err?.code || err?.status;
      const allNotFound =
        statusCode === 404 ||
        (Array.isArray(err?.errors) &&
          err.errors.length > 0 &&
          err.errors.every((e) => e?.reason === "notFound" || e?.code === 404));
      if (allNotFound) {
        return;
      }
      console.error(`Best-effort photo cleanup failed for ${prefix}:`, err?.message || err);
    }
  }
);