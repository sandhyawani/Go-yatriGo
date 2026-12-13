import { getJourneyLifecycle, getNormalizedMembers } from "./journeyLifecycle";

export function hubStatus(journey, now = new Date()) {
  const phase = getJourneyLifecycle(journey, now);
  const raw = String(journey.status || "").trim().toLowerCase();
  if (phase.isCancelled) return "cancelled";
  if (raw === "completed" || phase.isCompleted) return "completed";
  if (phase.isOngoing || ["active", "ongoing", "active now"].includes(raw)) return "active";
  return "upcoming";
}

const dayMs = 86400000;
const utcDay = value => value ? Math.floor(new Date(value).getTime() / dayMs) : NaN;

export function hubDates(journey, now = new Date()) {
  const first = utcDay(journey.startDate);
  const last = utcDay(journey.endDate);
  const today = utcDay(now);
  const valid = Number.isFinite(first) && Number.isFinite(last) && last >= first;
  const durationDays = valid ? last - first + 1 : null;
  const currentDay = valid ? Math.max(1, Math.min(durationDays, today - first + 1)) : null;
  return { durationDays, currentDay, untilStart: first - today };
}

export function hubMembers(journey) {
  const members = Array.isArray(journey.members) ? journey.members.filter(m =>
    m && m.user !== null && (!m.status || String(m.status).toLowerCase() === "active")) : [];
  return getNormalizedMembers({ ...journey, members });
}

export function hubSource(journey) {
  if (journey.sourceType === "explore") return "explore";
  const type = String(journey.journeyType || "").toLowerCase();
  return ["solo","solo journey"].includes(type) && hubMembers(journey).length <= 1 ? "solo" : "friends";
}

export function invitationState(invitation, now = new Date()) {
  const status = String(invitation.status || "").toLowerCase();
  if (status !== "pending") return status || "expired";
  const journey = invitation.journeyId;
  if (!journey?._id) return "expired";
  const phase = hubStatus(journey, now);
  if (phase === "cancelled") return "cancelled";
  if (phase !== "upcoming") return "expired";
  if (invitation.expiresAt && !(new Date(invitation.expiresAt) > now)) return "expired";
  return "pending";
}
