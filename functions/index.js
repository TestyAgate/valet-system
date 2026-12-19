const { onValueWritten } = require("firebase-functions/v2/database");
const admin = require("firebase-admin");

admin.initializeApp();
const db = admin.database();
const messaging = admin.messaging();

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

  const cleanupPromises = [];
  response.responses.forEach((res, idx) => {
    if (!res.success) {
      const code = res.error?.code || "";
      if (
        code === "messaging/registration-token-not-registered" ||
        code === "messaging/invalid-registration-token"
      ) {
        cleanupPromises.push(db.ref(list[idx].dbPath).remove().catch(() => {}));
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

function getStaffTargets(venueId, roles, usersObj) {
  const targets = [];
  Object.entries(usersObj).forEach(([uid, u]) => {
    if (!u || u.venueId !== venueId) return;
    if (roles.includes(u.role)) {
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
          body: `Thank you for using Tapbring! You can leave a gratuity for your valet anytime.`,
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
      const valetTargets = getStaffTargets(after.venueId, ["valet_runner", "master_admin"], allUsers);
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
            db.ref(`users/${otherUid}/fcmTokens/${otherKey}`).remove().catch(() => {})
          );
        }
      });
    });

    if (removals.length > 0) {
      await Promise.all(removals);
    }
  }
);