const { onValueWritten, onValueCreated } = require("firebase-functions/v2/database");
const { defineSecret } = require("firebase-functions/params");
const admin = require("firebase-admin");

const resendApiKey = defineSecret("RESEND_API_KEY");
const LEAD_ALERT_EMAIL = "tarek11225@hotmail.com";
// Upgrade to "Tapbring Leads <alerts@tapbring.com>" once tapbring.com is verified in Resend
const LEAD_FROM_EMAIL = "Tapbring Leads <onboarding@resend.dev>";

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

  const venueName = escapeHtml(app.venueName || "New Property");
  const venueType = escapeHtml(app.venueType || "-");
  const contactName = escapeHtml(app.contactName || "-");
  const email = escapeHtml(app.email || "-");
  const phone = escapeHtml(app.phone || "-");
  const cityCountry = escapeHtml(app.cityCountry || "Not specified");
  const dailyVolume = escapeHtml(app.dailyVolume || "Not specified");
  const planLabel = escapeHtml(app.planName || app.planId || "Signature");
  const notes = escapeHtml(app.notes || "None");
  const cleanWa = String(app.phone || "").replace(/[^\d]/g, "");
  const hqUrl = `${APP_BASE_URL}/?mode=app&tab=applications`;

  const html = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:600px;margin:0 auto;background:#0f172a;color:#f8fafc;border-radius:16px;overflow:hidden;border:1px solid #1e293b;">
      <div style="background:linear-gradient(135deg,#065f46 0%,#10b981 100%);padding:24px 28px;">
        <div style="font-size:12px;font-weight:800;letter-spacing:1.4px;text-transform:uppercase;color:#d1fae5;">Tapbring Inbound Lead</div>
        <h1 style="margin:6px 0 0 0;font-size:22px;font-weight:900;color:#ffffff;">${venueName}</h1>
        <div style="margin-top:6px;font-size:14px;color:#ecfdf5;font-weight:600;">${venueType} &bull; Preferred Plan: <strong>${planLabel}</strong></div>
      </div>

      <div style="padding:24px 28px;">
        <table style="width:100%;border-collapse:collapse;font-size:14px;">
          <tr><td style="padding:8px 0;color:#94a3b8;width:140px;">Contact</td><td style="padding:8px 0;color:#f8fafc;font-weight:700;">${contactName}</td></tr>
          <tr><td style="padding:8px 0;color:#94a3b8;">Work Email</td><td style="padding:8px 0;"><a href="mailto:${email}" style="color:#38bdf8;font-weight:700;text-decoration:none;">${email}</a></td></tr>
          <tr><td style="padding:8px 0;color:#94a3b8;">Phone / WhatsApp</td><td style="padding:8px 0;color:#f8fafc;font-weight:700;">${phone}</td></tr>
          <tr><td style="padding:8px 0;color:#94a3b8;">Location</td><td style="padding:8px 0;color:#f8fafc;">${cityCountry}</td></tr>
          <tr><td style="padding:8px 0;color:#94a3b8;">Daily Volume</td><td style="padding:8px 0;color:#f8fafc;">${dailyVolume}</td></tr>
          <tr><td style="padding:8px 0;color:#94a3b8;vertical-align:top;">Notes</td><td style="padding:8px 0;color:#cbd5e1;">${notes}</td></tr>
        </table>

        <div style="margin-top:24px;display:flex;gap:10px;flex-wrap:wrap;">
          <a href="${hqUrl}" style="display:inline-block;background:#10b981;color:#052e16;font-weight:800;text-decoration:none;padding:12px 18px;border-radius:10px;font-size:14px;">Open in Developer HQ</a>
          ${cleanWa ? `<a href="https://wa.me/${cleanWa}" style="display:inline-block;background:#1e293b;color:#34d399;border:1px solid #334155;font-weight:800;text-decoration:none;padding:12px 18px;border-radius:10px;font-size:14px;">Message on WhatsApp</a>` : ""}
          <a href="mailto:${email}?subject=${encodeURIComponent(`Tapbring Private Demo — ${app.venueName || "Your Property"}`)}" style="display:inline-block;background:#1e293b;color:#f8fafc;border:1px solid #334155;font-weight:800;text-decoration:none;padding:12px 18px;border-radius:10px;font-size:14px;">Reply by Email</a>
        </div>
      </div>
    </div>
  `;

  const resp = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      from: LEAD_FROM_EMAIL,
      to: [LEAD_ALERT_EMAIL],
      reply_to: app.email || undefined,
      subject: `New Tapbring Lead: ${app.venueName || "Property"} (${app.planName || app.planId || "Signature"})`,
      html
    })
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => "");
    console.error("Resend lead email failed:", resp.status, errText);
  }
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

    // 2. Instant HTML Email Alert to tarek11225@hotmail.com
    tasks.push(
      sendLeadAlertEmail(app).catch((err) => console.error("Lead email alert error:", err))
    );

    await Promise.all(tasks);
  }
);