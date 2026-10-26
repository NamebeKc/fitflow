// src/app/api/coach/assign/route.ts
import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";

import { getAdminAuth } from "@/lib/firebase-admin";
import {
  clearAssignments,
  coachingEnabled,
  partnerForAuthUid,
  writeAssignments,
} from "@/lib/coach-link-admin";
import { resolveMemberRefs } from "@/lib/data-grants-admin";
import {
  COACH_ASSIGN_MAX_CLIENTS,
  COACH_ASSIGN_MAX_DATES,
  COACH_ASSIGN_MAX_EXERCISES,
} from "@/lib/coach-link";
import { shiftISO, validISODate } from "@/lib/data-grants";
import { ACTIVITIES, type ActivityId } from "@/lib/profile";
import { INTENSITIES, type IntensityId } from "@/lib/workouts";
import type { PlanExercise } from "@/lib/plans";

/**
 * ── SETTING THE WORK ────────────────────────────────────────────────
 * A trainer prescribes a session for one client or for the whole
 * group, on one day or across a range. Writes
 * `users/{uid}/assignments/{date}` through the Admin SDK — the
 * browser is denied that path in `firestore.rules`, so this route is
 * the only way in and the consent check cannot be bypassed.
 *
 * ── THE CONSENT CHECK IS A RE-READ, NOT A TRUST ─────────────────────
 * `resolveClientRefs` looks the connection up again for every handle
 * in the request and drops anything not currently `connected`. A
 * trainee who disconnected thirty seconds after the trainer loaded
 * the roster is not written to. That is what makes "takes effect
 * instantly" true rather than aspirational.
 *
 * ── NO BACKDATING ───────────────────────────────────────────────────
 * A past date cannot be trained, and an assignment for one would sit
 * in a trainee's app as a task they have already failed. `plans.ts`
 * refuses backdated plans for the same reason. Yesterday is allowed
 * because the trainer's clock may be a day behind UTC.
 *
 * ── GROUP WRITES ARE ONE BATCH ──────────────────────────────────────
 * All or nothing. A trainer told "sent to 12" who finds four of them
 * without it has learned not to trust the feature, and that is not
 * recoverable with a retry button.
 */

export const dynamic = "force-dynamic";

const VALID_ACTIVITIES = new Set<string>(ACTIVITIES.map((a) => a.id));
const VALID_INTENSITIES = new Set<string>(INTENSITIES.map((i) => i.id));

interface AssignBody {
  memberRefs?: unknown;
  dates?: unknown;
  title?: unknown;
  activity?: unknown;
  intensity?: unknown;
  estimatedMinutes?: unknown;
  exercises?: unknown;
  note?: unknown;
  /** True removes this trainer's assignments on those dates instead. */
  clear?: unknown;
}

export async function POST(request: Request) {
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }

  let authUid: string;
  try {
    authUid = (await getAdminAuth().verifyIdToken(token)).uid;
  } catch {
    return NextResponse.json(
      { error: "Your session has expired. Please sign in again." },
      { status: 401 },
    );
  }

  const partner = await partnerForAuthUid(authUid);
  if (!partner) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }

  if (partner.get("status") !== "active" || !coachingEnabled(partner)) {
    return NextResponse.json(
      { error: "Coaching is switched off for your link." },
      { status: 409 },
    );
  }

  let body: AssignBody;
  try {
    body = (await request.json()) as AssignBody;
  } catch {
    return NextResponse.json({ error: "Bad request." }, { status: 400 });
  }

  /* ── Who ─────────────────────────────────────────────────────── */
  const requestedRefs = Array.isArray(body.memberRefs)
    ? body.memberRefs
        .filter((ref): ref is string => typeof ref === "string")
        .map((ref) => ref.trim())
        .filter((ref) => /^[0-9a-f]{12}$/.test(ref))
        .slice(0, COACH_ASSIGN_MAX_CLIENTS)
    : [];

  if (requestedRefs.length === 0) {
    return NextResponse.json(
      { error: "Choose at least one client." },
      { status: 400 },
    );
  }

  /* ── When ────────────────────────────────────────────────────── */
  const yesterday = shiftISO(new Date().toISOString().slice(0, 10), -1);
  const dates = Array.isArray(body.dates)
    ? Array.from(
        new Set(
          body.dates
            .map((date) => validISODate(date))
            .filter((date): date is string => date !== null && date >= yesterday),
        ),
      )
        .sort()
        .slice(0, COACH_ASSIGN_MAX_DATES)
    : [];

  if (dates.length === 0) {
    return NextResponse.json(
      { error: "Choose at least one day from today onwards." },
      { status: 400 },
    );
  }

  const slug = partner.id;

  let resolved: Map<string, { uid: string; displayName: string }>;
  try {
    resolved = await resolveMemberRefs("trainer", slug, requestedRefs);
  } catch (error) {
    console.error("[coach/assign] Resolve failed:", slug, error);
    return NextResponse.json({ error: "Unavailable." }, { status: 503 });
  }

  const uids = Array.from(resolved.values()).map((client) => client.uid);
  const dropped = requestedRefs.filter((ref) => !resolved.has(ref)).length;

  if (uids.length === 0) {
    return NextResponse.json(
      {
        error:
          "None of those clients are connected to you any more, so nothing was sent.",
      },
      { status: 409 },
    );
  }

  /* ── Clearing ────────────────────────────────────────────────── */
  if (body.clear === true) {
    try {
      const removed = await clearAssignments(slug, uids, dates);
      return NextResponse.json({ cleared: removed, clients: uids.length, dropped });
    } catch (error) {
      console.error("[coach/assign] Clear failed:", slug, error);
      return NextResponse.json({ error: "Unavailable." }, { status: 503 });
    }
  }

  /* ── What ────────────────────────────────────────────────────── */
  const exercises: PlanExercise[] = Array.isArray(body.exercises)
    ? body.exercises
        .filter(
          (exercise): exercise is { name: string; prescription: string; note?: string } =>
            Boolean(exercise) &&
            typeof exercise === "object" &&
            typeof (exercise as { name?: unknown }).name === "string" &&
            (exercise as { name: string }).name.trim().length > 0 &&
            typeof (exercise as { prescription?: unknown }).prescription ===
              "string" &&
            (exercise as { prescription: string }).prescription.trim().length > 0,
        )
        .map((exercise) => ({
          name: exercise.name.trim().slice(0, 60),
          prescription: exercise.prescription.trim().slice(0, 60),
          ...(typeof exercise.note === "string" && exercise.note.trim()
            ? { note: exercise.note.trim().slice(0, 160) }
            : {}),
        }))
        .slice(0, COACH_ASSIGN_MAX_EXERCISES)
    : [];

  if (exercises.length === 0) {
    return NextResponse.json(
      { error: "Add at least one exercise." },
      { status: 400 },
    );
  }

  const activity =
    typeof body.activity === "string" && VALID_ACTIVITIES.has(body.activity)
      ? (body.activity as ActivityId)
      : ("bodyweight" as ActivityId);

  const intensity =
    typeof body.intensity === "string" && VALID_INTENSITIES.has(body.intensity)
      ? (body.intensity as IntensityId)
      : ("moderate" as IntensityId);

  const estimatedMinutes =
    typeof body.estimatedMinutes === "number" &&
    Number.isFinite(body.estimatedMinutes)
      ? Math.min(240, Math.max(5, Math.round(body.estimatedMinutes)))
      : 40;

  const title =
    typeof body.title === "string" && body.title.trim()
      ? body.title.trim().slice(0, 80)
      : "Session from your trainer";

  const note =
    typeof body.note === "string" && body.note.trim()
      ? body.note.trim().slice(0, 400)
      : null;

  // A group id only when it IS a group, so a single client's
  // assignment is not retroactively described as one.
  const groupId =
    uids.length > 1 || dates.length > 1 ? randomBytes(6).toString("hex") : null;

  try {
    const written = await writeAssignments(uids, dates, {
      title,
      activity,
      intensity,
      estimatedMinutes,
      exercises,
      note,
      partnerSlug: slug,
      trainerName: (partner.get("name") as string) ?? slug,
      groupId,
    });

    return NextResponse.json({
      written,
      clients: uids.length,
      days: dates.length,
      // Surfaced rather than swallowed: a trainer who selected eight
      // and reached six should be told, not left to notice.
      dropped,
    });
  } catch (error) {
    console.error("[coach/assign] Write failed:", slug, error);
    return NextResponse.json({ error: "Unavailable." }, { status: 503 });
  }
}
