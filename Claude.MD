# Pling

Working name (not final). A presence app for close friends: see who's free to hang out right now, with a countdown timer on each person's availability. Built around intent, not location.

## Product summary

The core loop: a user flips their status to Available and optionally sets how long ("free for 45 min"). Their close friends see this in real time, along with an optional location. The point is to remove the "you free?" back-and-forth and make spontaneous hangouts easy.

Deliberately narrow. Things we are NOT building in v1:
- No in-app messaging. iMessage already does this better. Do not add chat.
- No follower graph, no likes/counts, no scrolling social feed.
- Location is optional, off by default, and toggleable per friend.

One deliberate exception to "no feed": the **Discover** tab — a nearby-events board
(campus orgs + friends posting one active event each, 24h expiry, no comments/likes/follows).
It exists as the future monetization surface (sponsored activities). It is NOT a social feed:
one post per user, auto-expiring, interest = one tap. Anything beyond that scope still needs
explicit confirmation before building.

Target user: college students in tight friend groups of 10-20 people. Network is built from phone contacts, so it stays small and trusted.

## v1 feature scope

Build only what tests the core habit loop:
1. Availability status with countdown timer
2. Friend list, added via phone number
3. Real-time status updates (friend's status changes reflect instantly)
4. Calendar integration to auto-set busy/free
5. Per-friend location toggle, default off

If a feature isn't on this list, confirm before building it.

## Tech stack

- **Frontend:** React Native (Expo). One codebase for iOS and Android. Dev is on a Mac so iOS simulator via Xcode is available.
- **Backend / data:** Firebase (free Spark tier). Use Firestore or Realtime Database with real-time listeners so status changes push without polling. Firebase Auth for phone-number SMS sign-in.
- **Custom backend:** Java / Spring Boot, only if something genuinely can't live in Firebase. For v1, assume it's not needed. Do not stand up a Java server unless we explicitly decide a feature requires it.

Cost constraint: this is a zero-budget project. Stay on free tiers. Watch Firebase phone-auth SMS usage (10k/month free); email auth is an acceptable fallback to defer SMS cost.

## Owner background

Solo builder. Strong in Java, comfortable with HTML/CSS/JS, learning React Native. Previously built a full-stack lunch pre-order app (JS frontend, Java backend, MongoDB), so full request cycle, data modeling, and deployment basics are familiar. React Native and Firebase are the new parts.

## How I want to work with Claude Code

- Explain React Native and Firebase concepts as we hit them. I'm learning these as I build.
- I write the core logic myself: timer state, friend-list management, status sync. Claude scaffolds, generates boilerplate, debugs, and converts mockups to components.
- Always test or sanity-check generated code before presenting it as done. Flag anything that's a guess.
- Keep changes small and reviewable. Don't refactor large areas without asking.

## Design direction

Sleek, minimal, fast, and feels fast. Theme is soft blue-to-purple gradients, white floating cards on a light lavender background, large rounded corners (~24-28px), gentle shadows, frosted-glass bottom nav. There is an existing HTML mockup of the home screen that defines the look; match it when building real screens.

Home screen layout:
- App name top left, settings gear + notification bell top right.
- Hero card with your own status: a slide-to-set Available/Busy control, a duration pill ("Free for 45 min"), and an "Auto-off" toggle.
- "Your circle" list: each friend is a row with a colored status dot (green free / yellow away / gray offline), name, location, and a small countdown for free friends.
- Bottom nav, 4 tabs: Home, Circles, Plans, Discover.

## Tab meanings (as shipped)

- **Home:** your status + friends' live availability + the Friends/Invites feed. Routines and
  the start-a-hangout flow live here too.
- **Circles:** Friends + Groups behind a segmented control (add/manage friends via phone
  contacts; groups with shared best-times heatmap and proposed events).
- **Plans:** long-lead coordination — hangouts/events with RSVPs, plus the Activity Ideas
  carousel (future sponsored slots).
- **Discover:** nearby events board (see scope note above).
- Notifications ("Pings") are a bell + dropdown on every tab, not a tab of their own.

## Current state

- Marketing landing (index.html) + full HTML prototype (app/groups/plans/friends/discover
  pages) define the visual direction and demo dataset.
- React Native app (pling-rn/) implements the same surface against Firebase (Spark tier),
  with a USE_FIREBASE flag that flips between live Firestore and the mock seed data.
- Shared root listeners live in pling-rn/lib/live.tsx (background-paused, read-cost-guarded);
  security rules enforce per-friend location sharing, self-only RSVPs, and pinned pling senders.
- Next: TestFlight beta with the target friend group; validate the habit loop.

## Naming note

"Pling" is a placeholder. Don't hardcode the name in ways that are painful to change later; keep it in one config/constant so a rename is trivial.