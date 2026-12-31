const { onValueWritten, onValueCreated, onValueDeleted } = require("firebase-functions/v2/database");
const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { defineSecret } = require("firebase-functions/params");
const admin = require("firebase-admin");

const resendApiKey = defineSecret("RESEND_API_KEY");
const LEAD_ALERT_EMAILS = [
  "shaded.11225@gmail.com",
  // Add more recipients here after verifying tapbring.com in Resend:
  // "partner@example.com",
  // "sales@tapbring.com"
];

const LEAD_FROM_EMAIL = "Tapbring <alerts@tapbring.com>";

admin.initializeApp();
const db = admin.database();
const messaging = admin.messaging();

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

    const rawQuery = String(request.data?.codeOrPlate || "").trim().toUpperCase();
    const cleanQuery = normalizeLookupToken(rawQuery);
    if (cleanQuery.length < 3) return { matches: [] };

    const isExplicitVipCode = /^VIP[\s\-–—]*\d+$/i.test(rawQuery);
    const queryDigits = rawQuery.replace(/\D/g, "");
    const isPureDigits = /^\d+$/.test(cleanQuery);
    const codeLookupDigits = (isExplicitVipCode || isPureDigits) ? queryDigits : "";
    const allowPartialPlate = !isExplicitVipCode && cleanQuery.length >= 4;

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
    if (!ticketId) {
      throw new HttpsError("invalid-argument", "Missing ticket ID.");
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

    // Look up the registered guest server-side (never exposes /users to the app)
    let guestUser = null;
    if (ticket.customerId) {
      const gSnap = await db.ref(`users/${ticket.customerId}`).get();
      if (gSnap.exists()) guestUser = gSnap.val();
    }
    if (!guestUser && ticket.vehicle?.licensePlate) {
      const targetPlate = String(ticket.vehicle.licensePlate).trim().toUpperCase();
      const usersSnap = await db.ref("users").get();
      usersSnap.forEach((child) => {
        if (guestUser) return;
        const u = child.val();
        if (
          u?.garage &&
          Object.values(u.garage).some(
            (car) => String(car.licensePlate || "").trim().toUpperCase() === targetPlate
          )
        ) {
          guestUser = u;
        }
      });
    }

    const rawPhoneDigits = String(guestUser?.phone || ticket.guestPhone || "").replace(/\D/g, "");
    const hasPhoneCheck = rawPhoneDigits.length >= 4;
    const expectedLast4 = hasPhoneCheck ? rawPhoneDigits.slice(-4) : "";
    const maskedPhone = hasPhoneCheck
      ? `+${rawPhoneDigits.slice(0, Math.min(3, rawPhoneDigits.length - 4))} ••• ••••`
      : "No phone on file";
    const expectedEmail = String(guestUser?.email || "").trim().toLowerCase();
    const guestName = guestUser?.name || ticket.guestName || "Registered Guest";

    if (action === "hint") {
      return {
        guestName,
        hasPhoneCheck,
        maskedPhone,
        hasEmailCheck: Boolean(expectedEmail)
      };
    }

    if (action !== "verify") {
      throw new HttpsError("invalid-argument", "Invalid action.");
    }

    if (hasPhoneCheck) {
      if (String(request.data?.phoneLast4 || "").trim() !== expectedLast4) {
        throw new HttpsError("invalid-argument", "Last 4 digits of registered phone do not match.");
      }
    } else if (expectedEmail) {
      if (String(request.data?.email || "").trim().toLowerCase() !== expectedEmail) {
        throw new HttpsError("invalid-argument", "Registered account email does not match.");
      }
    }

    if (!request.data?.idChecked) {
      throw new HttpsError("invalid-argument", "Confirm physical Government ID / Driver’s License first.");
    }

    const pinSnap = await db.ref(`venueSecrets/${ticket.venueId}/managerPin`).get();
    const expectedManagerPin =
      pinSnap.exists() && /^\d{6}$/.test(String(pinSnap.val()))
        ? String(pinSnap.val())
        : "123456";

    if (String(request.data?.managerPin || "").trim() !== expectedManagerPin) {
      throw new HttpsError("permission-denied", "Incorrect 6-digit Manager PIN.");
    }

    const activeHandoverPin =
      ticket.handoverPin || String(Math.floor(1000 + Math.random() * 9000));

    await db.ref(`tickets/${ticketId}`).update({
      handoverPin: activeHandoverPin,
      emergencyVerification: {
        verifiedAt: Date.now(),
        verifiedBy: String(request.data?.staffName || caller.name || caller.email || "Manager").slice(0, 80),
        method: hasPhoneCheck ? "phone_last4_and_id" : "email_and_id",
        reason: "dead_battery_or_lost_device"
      }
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

async function getCustomerTargets(ticketId, ticket, usersObj) {
  const targets = [
    ...extractTokensFromMap(ticket.guestFcmTokens, `tickets/${ticketId}/guestFcmTokens`)
  ];

  const matchedUids = new Set();
  if (ticket.customerId && usersObj[ticket.customerId]) {
    matchedUids.add(ticket.customerId);
  }

  const plate = (ticket.vehicle?.licensePlate || "").trim().toUpperCase();
  if (plate) {
    Object.entries(usersObj).forEach(([uid, u]) => {
      if (!u || !u.garage) return;
      const hasPlate = Object.values(u.garage).some(
        (car) => (car.licensePlate || "").trim().toUpperCase() === plate
      );
      if (hasPlate) matchedUids.add(uid);
    });
  }

  matchedUids.forEach((uid) => {
    targets.push(...extractTokensFromMap(usersObj[uid]?.fcmTokens, `users/${uid}/fcmTokens`));
  });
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

    // B. Auto-link customerId + VIP status by license plate so customers only query their own tickets
    const normalizedPlate = (after.vehicle?.licensePlate || "").trim().toUpperCase();
    if (!after.customerId && normalizedPlate && after.status !== "draft") {
      const allUsers = await loadUsers();
      const matchedEntry = Object.entries(allUsers).find(([, u]) => {
        if (!u || !u.garage) return false;
        return Object.values(u.garage).some(
          (car) => (car.licensePlate || "").trim().toUpperCase() === normalizedPlate
        );
      });
      if (matchedEntry) {
        const [matchedUid, matchedUser] = matchedEntry;
        await db.ref(`tickets/${ticketId}`).update({
          customerId: matchedUid,
          isVipMember: Boolean(matchedUser.isVipMember)
        });
      }
    }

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

    const allUsers = await loadUsers();
    const tasks = [];

    if (customerMessages.length > 0) {
      const customerTargets = await getCustomerTargets(ticketId, after, allUsers);
      customerMessages.forEach((msg) => {
        tasks.push(sendToTargets(customerTargets, { ...msg, link: ticketLink, ticketId, targetRole: "customer" }));
      });
    }

    if (valetMessages.length > 0 && after.venueId) {
      const portfolioSnap = await db.ref(`venues/${after.venueId}/portfolioId`).once("value");
      const venuePortfolioId = portfolioSnap.exists() ? String(portfolioSnap.val()) : "";
      const valetTargets = getStaffTargets(after.venueId, ["valet_runner", "master_admin"], allUsers, venuePortfolioId);
      valetMessages.forEach((msg) => {
        tasks.push(sendToTargets(valetTargets, { ...msg, link: staffLink, ticketId, targetRole: "staff" }));
      });
    }

    if (washMessages.length > 0 && after.venueId) {
      const washTargets = getStaffTargets(after.venueId, ["wash_team"], allUsers);
      washMessages.forEach((msg) => {
        tasks.push(sendToTargets(washTargets, { ...msg, link: staffLink, ticketId, targetRole: "staff" }));
      });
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
    if (!after || !after.token) return;

    const ownerUid = event.params.uid;
    const tokenKey = event.params.tokenKey;
    const tokenValue = after.token;

    const usersSnap = await db.ref("users").once("value");
    if (!usersSnap.exists()) return;

    const removals = [];
    Object.entries(usersSnap.val()).forEach(([otherUid, u]) => {
      if (otherUid === ownerUid || !u?.fcmTokens) return;
      Object.entries(u.fcmTokens).forEach(([otherKey, entry]) => {
        if (otherKey === tokenKey || entry?.token === tokenValue) {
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

  const recipients = LEAD_ALERT_EMAILS
    .map((addr) => String(addr || "").trim())
    .filter(Boolean);
  if (recipients.length === 0) {
    console.warn("LEAD_ALERT_EMAILS is empty; skipping email alert.");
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

  const payload = {
    from: LEAD_FROM_EMAIL,
    to: recipients,
    subject: `New Tapbring Lead: ${app.venueName || "Property"} (${app.planName || app.planId || "Signature"})`,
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

    const tasks = [];

    // 1. Always-On Phone Push to all Developer HQ devices
    tasks.push(
      (async () => {
        const usersSnap = await db.ref("users").once("value");
        const devTargets = getDeveloperTargets(usersSnap.val() || {});
        if (devTargets.length === 0) return;

        await sendToTargets(devTargets, {
          title: `New Lead: ${app.venueName || "Property"}`,
          body: `${app.contactName || "Contact"} • ${app.planName || app.planId || "Signature"}${app.cityCountry ? ` • ${app.cityCountry}` : ""}`,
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

const STORAGE_BUCKET_NAME = "valet-system-ef398.firebasestorage.app";
const SAFE_VENUE_ID_RE = /^[a-zA-Z0-9_-]{1,64}$/;
const SAFE_TICKET_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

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