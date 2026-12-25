# 666 Fitness — Architecture

Personal bodybuilding performance system. Next.js 16 (App Router, JavaScript), React 19,
MongoDB + Mongoose 9, Motion 15, Recharts 3, Lucide icons, plain CSS + CSS Modules.

## 1. Requirement priorities

1. Reliable workout tracking (never lose a set) → active session lives in `localStorage`,
   written on every change; finished sessions go through an idempotent outbox.
2. Accurate history → sessions are **snapshots**. Editing a template or an exercise never
   rewrites a past session (name, muscles, rep range, load type are copied into the session).
   Only the athlete can correct one: editing a finished workout can change which exercise its sets
   belong to, and records are rebuilt for both exercises.
3. Progressive overload → double-progression engine + validated PR rules (see §6).
4. Mobile usability → full-screen live workout, numeric keyboards, 48px+ targets,
   "tap ✓ on an empty row = log the shown target".
5. Analytics → all charts are computed from stored sessions/logs; empty states when no data.
6. Premium UI → design tokens, glass surfaces, purposeful motion, reduced-motion support.

## 2. Folder layout

```
app/
  layout.js                 fonts, theme bootstrap, providers
  manifest.js               PWA manifest
  offline/page.js           offline fallback
  (auth)/login, register    public pages
  onboarding/page.js        first-run profile + programme setup
  (app)/layout.js           AppShell (sidebar / bottom nav), all pages are client components
  page.js                   redirects / to /dashboard
  (app)/dashboard           Dashboard
  (app)/workout/…           today, live session, session detail / edit / summary
  (app)/history             calendar + training history
  (app)/program/…           schedule modes, weekly schedule, template editor
  (app)/exercises/…         library + detail
  (app)/progress            overload, PRs, strength, muscle volume, smart insights
  (app)/coach               666 AI Coach: chat, saved conversations, insight cards (see §8)
  (app)/body                weight, measurements, composition, progress photos
  (app)/nutrition | cardio | recovery | achievements | settings
  api/…                     route handlers (see §4)
components/ui               design-system primitives
components/app              AppShell, navigation, sync status, profile context, shared app widgets
components/charts           Recharts wrappers (one axis, table view, legend rules)
components/<feature>        feature components
lib/                        server + shared logic
lib/calc/                   pure calculation modules (unit tested in tests/)
lib/demo/                   the moving figure on exercise pages: body.js (pose to joints), gear.js (equipment),
                            moves.js (one movement per built-in exercise), stage.js (WebGL, no library)
lib/coach/                  666 AI Coach: AI connection, data look-ups, saved chats, insight cards
lib/client/                 browser-only helpers (api client, data cache, outbox, active workout, PWA)
lib/integrations/           wearable data: one shape per day and how it merges (see §9)
models/                     Mongoose schemas
data/                       seed data: exercises, default programme, foods, achievements
data/poya.js                Poya days (gym closed, so rest days); add each year once it is gazetted
public/sw.js                service worker (caching, push, lock-screen card)
public/sw-lock.js           rules for the lock-screen card, loaded by sw.js and by the tests
public/icons/               app icons and in-app logo, built from assets/brand/logo-source.webp
scripts/build-icons.mjs     `npm run icons`: regenerates public/icons from the logo
proxy.js                    auth gate for pages (Next 16 "proxy", formerly middleware)
android/                    666 Sync, the phone app that reads Health Connect (see §9)
scripts/dev-db.mjs          local MongoDB for development (real mongod, persistent dbPath)
```

## 3. Data model (MongoDB)

All documents carry `user` (ObjectId) and timestamps. Every query filters by `user`.

| Collection | Purpose / key fields |
|---|---|
| `users` | email, passwordHash (bcrypt), tokenVersion, failedLogins, lockUntil |
| `profiles` | 1:1 with user. name, avatarFileId, age, sex (optional), heightCm, startWeightKg, targetWeightKg, goal, experience, units, scheduleMode, scheduleModeHistory[{mode, from}], repRanges, restDefaults, nutritionTargets, prefs (animations, theme, sound, vibration, autoRest, wakeLock, progressionSessions), onboarded |
| `exercises` | per-user library (seeded copy, fully editable). name, primary, secondary[], equipment, category, difficulty, loadType, repMin/Max, increment, instructions[], tips[], mistakes[], variations[], alternatives[], involvement[{muscle, factor}] (optional, only shares other than ½), notes, favorite, imageFileId, isCustom, archived, parentKey, demo (own exercises: key of the built-in movement to show, '' for none) |
| `programs` | active programme. templates[] (embedded), modes[{key, label, icon, archived}], schedules {mode key: {mon…sun: templateId \| null}}. An empty `modes` means the default University and Vacation. A deleted mode that past days or workouts used is archived, not removed, so those days keep their plan and name |
| `schedule_overrides` | date → templateId or rest (reschedule) |
| `workout_sessions` | **snapshot** of a performed workout (see below). Unique `{user, clientId}` |
| `personal_records` | PR events rebuilt from history per exercise |
| `recommendations` | accepted / rejected overload suggestions |
| `body_measurements` | dateKey, weightKg, 14 circumferences, composition fields (all optional) |
| `progress_photos` | dateKey, category, fileId (GridFS), note, optional weightKg and milestone |
| `foods` | built-in (user = null) + custom foods, nutrition per 100 g, optional serving |
| `nutrition_logs` | dateKey, meal, foodId/name snapshot, grams, macros snapshot; water entries |
| `saved_meals`, `meal_plans` | meal templates and weekday plans |
| `cardio_sessions` | type, duration, distance, speed, incline, HR, calories, intensity, sessionId |
| `recovery_logs` | one per dateKey: sleep, quality, soreness, fatigue, energy, stress, source ('device' when only a phone filled it in), device {sleepHours, steps, hrAvg, hrMin, hrMax, restingHr, hrvMs, totalKcal, activeKcal} |
| `achievements` | unlocked badge + unlockedAt + seen |
| `notifications` | in-app notifications (PRs, unlocks, sync issues) |
| `invites` | sign-up codes made by the owner: code, note, maxUses, usedCount, expiresAt (removed by MongoDB after that) |
| `coachchats` | 666 AI Coach conversations: title, messages[{role, text, status, sources, proposals}], reply (lock while an answer is written) |
| `coachusages` | questions and AI tokens per user and day, for the limits; removed by MongoDB after 60 days |
| `push_devices` | browsers registered for push: endpoint, keys, `alertAt` (rest end being waited for) |
| `syncdevices` | phones linked with 666 Sync: name, tokenHash, syncedAt, lastDay |
| `synccodes` | codes that link a phone: codeHash, expiresAt (removed by MongoDB after that) |
| GridFS `uploads` | images (progress photos, avatar, exercise refs); metadata.user enforced on read |

### Workout session shape (uniform for straight sets, supersets and dropsets)

```
session {
  clientId, templateId, templateName, scheduleMode, dateKey, startedAt, endedAt,
  durationSec, pausedSec, bodyweightKg, notes, status,
  entries: [{
    blockId, section, kind: 'straight' | 'superset', order, skipped, notes,
    targetSets, repMin, repMax, restSec, technique,
    exercises: [{ exerciseId, name, primary, secondary[], equipment, loadType }],   // A, B …
    sets: [{                                  // a "round" for supersets
      setNumber, isWarmup, completed, completedAt, notes,
      parts: [{ stages: [{ weightKg, reps }], rir, rpe }]   // one part per exercise
    }]                                                     // stages[1..] = dropset stages
  }],
  cardio: { type, minutes, distanceKm, … } | null
}
```

## 4. API (route handlers)

`lib/api.js#route()` wraps each handler: DB connect, session check, same-origin check for
mutations, zod validation, uniform JSON errors. The client sends `x-today: YYYY-MM-DD`
(local date) so "today" is the athlete's day, not the server's UTC day.

```
auth/register | login | logout                profile (GET/PUT)          me
program (GET/PUT)  program/mode (PUT)          schedule/overrides (GET/POST/DELETE)
exercises (GET/POST)  exercises/[id] (GET/PUT/DELETE)  exercises/[id]/history
workouts (GET/POST idempotent)  workouts/[id] (GET/PUT/DELETE)  workouts/prefill
progress/overload  progress/recommendations  records  analytics  insights  dashboard
analytics/muscles (26 weeks of sets per muscle and day)   insights/report (Smart insights)
body/measurements[/id]   photos (GET/POST multipart)  photos/[id]  files/[id]
nutrition/foods  nutrition/logs[/id]  nutrition/meals[/id][/log]  nutrition/plan[/apply]
nutrition/copy  nutrition/summary
cardio[/id]  recovery  achievements  export (json|csv)  import (json backup)
coach  coach/insights  coach/messages (POST, streams NDJSON)  coach/chats/[id] (GET/PATCH/DELETE)
coach/chats/[id]/stop  coach/chats/[id]/proposals/[pid] (PATCH)
sync (GET, POST a code)  sync/[id] (DELETE)  sync/data (DELETE)
sync/link (POST with a code, DELETE)  sync/days (POST)   called by the phone app with its own key
```

## 5. Offline & sync

* Service worker (`public/sw.js`, production only): precaches `/offline` and the icons,
  cache-first for hashed `/_next/static` assets, network-first for pages with the last cached
  copy (then `/offline`) as fallback. It never caches `/api/*`: private data and photos always
  go through authentication.
* Data cache: `useApi` keeps the last good response per URL in memory and
  `localStorage['t666:cache:*']` (stale-while-revalidate), so visited pages show data offline.
  Signing out clears it, the outbox, the active workout and the cached pages.
* Install prompt and "update ready" state live in `lib/client/pwa.js` (Settings → App).
* Loading screen (`components/app/LoadingScreen.js`): in the server's HTML and animated by CSS
  alone, so it shows before any JavaScript arrives and keeps moving while the app starts. The logo
  sits where the phone's own start screen puts it. It leaves when the page is drawn and has no
  `aria-busy` placeholder left, so mark new placeholders that way, and after 5 s at most. The first
  open of a session shows it for at least one second; reloads and a workout in progress are never
  held back.
* Active workout: `localStorage['t666:active-workout']`, rewritten on every change → survives
  reloads, crashes, closed tabs. A "Resume workout" banner restores it.
* Outbox: mutations that fail on network errors are queued in `localStorage['t666:outbox']`
  and replayed on `online`, on app start and every 30 s. Every create carries a `clientId`;
  the server upserts with `$setOnInsert` on `{user, clientId}` so replays can never
  duplicate or overwrite a record that was edited later (conflict-safe).
* Header pill shows Online / Offline / n pending.

### Rest alerts and the lock-screen card

Android freezes a background page within about a minute, so no timer in the page can announce
the end of a rest. Two parts cover that:

* **Push** (`lib/push.js`, `/api/push*`): when the app goes to the background during a rest it
  posts the end time to `/api/push/rest`. The route answers at once, waits in `after()`, and
  sends a push if `alertAt` still matches, so a skipped or changed rest sends nothing. Rests
  over 240 s are handed to a fresh request to stay under `maxDuration`. The VAPID key pair is
  derived from `AUTH_SECRET` (`lib/vapid.js`): no extra variable, and devices re-register by
  themselves if the secret changes.
* **Card** (`public/sw.js` + `sw-lock.js`): the page hands the service worker a snapshot of the
  unfinished sets (`lib/client/lockscreen.js`). Its buttons update that snapshot and are queued
  in IndexedDB; the app replays the queue through `completeSetIn`, the same function a tap in
  the app uses, when it is next awake. Browsers allow about two buttons and no live countdown,
  so the card shows the time the rest ends.

`components/app/LockScreenBridge.js` connects the two to page visibility.

## 6. Calculation rules

* e1RM (Epley) only for 1–15 reps, top stage only, labelled *estimate*.
* Working set = completed, not warm-up. Superset rounds count one set per exercise.
* Volume = Σ weight × reps over all stages (bodyweight moves use session bodyweight + added load).
* PRs (no PR on first exposure — that is the baseline):
  * weight — heavier top stage than any previous working set
  * reps — more reps at the *exact same* weight than ever before
  * e1RM — higher estimate from a set of ≤12 reps
  * volume — higher session volume **without** doing more sets than the previous best
* Double progression: when every working set at the current weight reaches the top of the
  rep range (for N consecutive sessions, default 1), suggest + increment (equipment based:
  2.5 kg barbell/machine/cable, 2 kg dumbbell, 4 kg kettlebell). Accept / reject is stored.
* Muscle volume: primary muscle = 1 direct set; each secondary = 0.5 indirect set unless the
  exercise stores another share; reported separately. Indirect sets are labelled an estimate.
  The share is read from the exercise, so changing it also applies to past sessions; the
  recorded sets never change.
* Comparison (`lib/calc/compare.js`): sessions are compared set by set, warm-ups left out. The
  live workout compares only the sets done so far with the same sets last time.
* Trends (`lib/calc/trends.js`): an exercise needs 3 sessions before it is called improving,
  steady or below earlier sessions.
* Smart insights (`lib/calc/assistant.js`): rules over the last 91 days, no AI service. Each
  item is measured, an estimate or a suggestion; a section without enough records says what
  it needs. Nothing in it changes the programme.
* Share pictures (`lib/calc/shareCards.js` decides what each one says, `lib/client/drawCard.js`
  draws it, `components/app/ShareButton.js` is the button and its window): made on the device and
  uploaded nowhere. Every screen with records of its own has one: workouts, weeks and months, plans,
  exercises, records, muscles, progress, food, meal plans, cardio, body weight, measurements,
  photos, recovery and badges. A builder returns null when there is nothing to show, and then there
  is no button. A picture never carries the person's name, notes, heart rate, or stress and soreness
  answers, and does not count missed or planned sessions. Body weight appears only on its own
  picture, or on a photo when switched on; the food list is off until switched on. Volume includes
  body weight (above), so bodyweight exercises show reps instead of volume, and a week or month
  shows volume without reps. The picture is ready before Share is tapped because browsers open the
  share menu only straight after a tap.
* Readiness: weighted score from the latest recovery check-in; labelled as an estimate,
  not a diagnosis.

## 7. Security

* bcrypt (12 rounds) password hashes; JWT (HS256, `jose`) in an httpOnly, SameSite=Lax,
  Secure (prod) cookie; `tokenVersion` revokes sessions on password change / "log out all",
  which also unlinks 666 Sync phones.
* Account lock for 15 min after 5 failed logins.
* After the first account, sign-up needs an invite code (`invites`: 10 random characters, a
  set number of uses, 30 days). The owner, meaning the oldest account, creates and cancels them
  in Settings. The code is checked before the email, so sign-up does not reveal who has an
  account. `ALLOW_REGISTRATION=true` opens sign-up to anyone.
* Mutations require a same-origin `Origin` header + JSON or multipart bodies.
* Images are stored in GridFS and only served to their owner (`Cache-Control: private, no-cache`
  with an ETag, so the browser re-checks the session before showing a cached copy).

## 8. 666 AI Coach

An added page (`/coach`). It reads the same records as the other pages and changes none of them.

* **Flow**: `POST /api/coach/messages` saves the question, then `lib/coach/reply.js` runs the
  conversation with the AI for up to 6 rounds. The AI asks for data through the look-ups in
  `lib/coach/tools.js`; each one runs on the server for the signed-in user only. No look-up takes
  a user id, and none writes. The answer streams to the browser and is saved when complete, also
  if the browser has gone away.
* **Grounding**: look-ups return figures from `lib/calc`, so the coach and the charts agree. Every
  answer keeps the records it was based on (`sources`), shown under "Checked n parts of your log".
  Answers label what is measured, estimated or suggested.
* **Changes** are proposals. The server builds and validates them (`lib/coach/suggest.js`); the
  browser applies one only after Approve, through the normal schedule and programme routes. A
  proposal is refused if the plan has changed since.
* **Dashboard shortcut** (`components/coach/CoachButton.js`): a floating link to the chat, shown only
  to accounts that can use it. `lib/client/movable.js` handles the dragging and keeps the spot in
  this browser.
* **Smart Insights cards** (`lib/coach/cards.js`) are calculated, not AI-written, and work without
  an AI key.
* **Privacy**: name, email, age, photos and other accounts are never sent. Text inside records is
  marked as data, not instructions. What else is sent depends on the service (`coachRules()` in
  `lib/coach/provider.js`):
  * **Gemini, free tier**: training records only, and only the owner's. Google may use free-tier
    content to improve its products and people there may read it. Left out: body weight, target
    weight, goal, measurements, photo dates, food, cardio, check-ins and notes. Volume is
    recalculated without body weight, because sets × body weight would show it. Other accounts
    see the Smart Insights cards but cannot use the chat.
  * **Claude**: those records as well (photos only as dates and poses), for every account.
* **Limits**: 6 questions a minute and `COACH_DAILY_MESSAGES` a day per person, 2,000 characters
  per question, 200 saved conversations. One model call may write 8,000 tokens with Claude and
  16,000 with Gemini, where hidden reasoning counts too.
* **Display**: `lib/coach/markdown.js` turns an answer into data that React renders. HTML stays
  text and links lose their address.

### Switching it on

Set one of these where the app runs (Vercel → Settings → Environment Variables), then redeploy:

| Variable | Use |
|---|---|
| `GEMINI_API_KEY` | a free key from aistudio.google.com/apikey. Used first when several are set. Do not set up billing for its project: that ends the free tier |
| `ANTHROPIC_API_KEY` | a key from the Claude Console, billed by Anthropic |
| `AI_GATEWAY_API_KEY` | a key from Vercel → AI Gateway, billed by Vercel |
| `COACH_PROVIDER=vercel` | the gateway with the deployment's own identity, so no key |

Optional: `COACH_MODEL` and `COACH_DAILY_MESSAGES` (default 40).

**Gemini** (`lib/coach/gemini.js`) uses Google's Interactions API with `store: false`. The free tier
limits requests per minute and per day, for each model, and one question takes several requests.
So the coach works down `FREE_MODELS` when a model's limit is reached or it is busy, and says so
once all of them are used up. Daily limits start again at midnight in California. Google shows the
exact numbers only at aistudio.google.com/rate-limit. A `COACH_MODEL` that starts with `gemini`
replaces the whole list. Free models change: compare the list with Google's pricing page now and
then. The server log names each model that was skipped and why (`[coach] google …`).

**Claude** defaults to `claude-opus-5-6` (through the gateway `anthropic/claude-opus-5.6`). Set a
spending limit at the provider as well. Claude Opus 5.6 requires that Anthropic keeps requests for
30 days. With a direct key, Anthropic's refusal fallback is on: if a safety filter declines an
ordinary question, another Claude model answers it.

## 9. Health Connect and 666 Sync

A web page cannot read Health Connect, so a small Android app does it: 666 Sync, in `android/`
(Kotlin, one screen, no accounts or keys of its own). It reads sleep, steps, heart rate, resting
heart rate, heart rate variability and calories burned, and sends daily numbers to this site only.

* **Linking.** Settings → Data makes an 8-character code (`synccodes`: hashed, 10 minutes, works
  once, a new one replaces the last). `POST sync/link` trades it for a random 256-bit key that
  stays on the phone; `syncdevices` keeps its hash. The key can add days and unlink itself, and
  can read nothing. At most 5 phones. "Sign out everywhere" and deleting the account remove them;
  a backup never contains them.
* **Days.** The first sync and "Sync now" send 30 days, the background job (WorkManager, about
  every 4 hours, if background reading is allowed) sends 7, or 30 after more was allowed. Steps,
  heart rate and active calories are Health Connect's own daily figures, which leave out double
  counting. Calories burned are added up from the records of one source app per day, because
  Health Connect's total is partly an estimate and exists even for days without a record. A night
  belongs to the day it ended on, comes from one source app, and leaves out time awake.
* **What is missing.** The app lists, for each kind of data, on how many of the last 30 days Health
  Connect had it, or that it is not allowed. Only these counts are kept on the phone. The Recovery
  page names what never arrived or stopped arriving (`syncGaps()`).
* **Only current numbers.** The Recovery page shows a value from today or yesterday. Anything older
  is given as "none since" its date. Heart rate is shown as lowest to highest, not as an average:
  watches take most readings during workouts, so an average says little about the day.
* **Merging.** `mergeWearableDay()` stores the numbers under `RecoveryLog.device` and fills
  `sleepHours` only while the athlete has not typed it (`device.sleepFromDevice`). Emptying the
  field brings the device value back. Odd readings are dropped one by one by `normaliseDay()`.
* **Not a check-in.** A day that only a phone filled in has `source: 'device'`. It counts towards
  sleep averages, but gives no readiness score and does not count for achievements or "last three
  check-ins" (`isCheckIn()`). Steps, heart rate and calories are shown as recorded, with no advice drawn
  from them, and are not sent to the 666 AI Coach.
* **Building it.** `android/README.md`. The signing key is private and git-ignored: an update only
  installs over a copy signed with the same key.

Apple Health, Garmin and Fitbit are listed in `lib/integrations/wearables.js` as planned. Each
needs its own app or OAuth connection, then the same merge.

## 10. Environment

```
MONGODB_URI=mongodb+srv://…            # Atlas in production
AUTH_SECRET=<64 random hex chars>
ALLOW_REGISTRATION=false
GEMINI_API_KEY=…                       # optional, switches on the 666 AI Coach (see §8)
```

Local: `npm run db` (persistent local mongod on 27017) then `npm run dev`.
