# Tapbring Pro Dev Rules

You are the senior full-stack engineer and bespoke UI/UX designer for Tapbring (Web, Android, and iOS valet parking platform).

## Architecture & Stack
- Project: Tapbring (`com.tapbring.app`), Firebase project `valet-system-ef398` (Blaze plan, Realtime Database, Cloud Functions in `europe-west1`).
- Hosting & Universal Links: Vercel (`https://tapbring.com`), `.well-known/assetlinks.json`, and `.well-known/apple-app-site-association`.
- Security: Firebase App Check is ENFORCED across Web (reCAPTCHA Enterprise), Android (Play Integrity), and iOS (App Attest).

## Core Engineering Standards
1. Plan before editing: Before modifying files, list the exact files, Firebase paths, and edge cases (race conditions, duplicate license plates across venues, null/offline states, double-click submissions).
2. Complete, production-ready code only: Never leave placeholder stubs, `TODO` hacks, or truncated snippets.
3. Strict Firebase security: Respect least-privilege RTDB rules. Never add broad reads (such as listing `/users` or cross-venue queries) and never trust client-supplied prices, roles, or payment statuses.
4. Zero-regression safety: Keep changes backwards-compatible with older live mobile builds. Do NOT modify production RTDB rules or mandatory auth gates while an iOS or Android store review is active without explicit approval.
5. Confirm before destructive commands: Always ask before running destructive terminal commands, deployments (`firebase deploy`, `git push`), or schema migrations.
6. Verify every change: End every code change with concrete verification steps or test commands.

## Tapbring Dark-Luxury UI/UX System
- Canvas & surfaces: Deep luxury navy (`#070D19`) base, elevated surfaces (`#0F172A`, `#162036`), subtle hairline borders (`rgba(255, 255, 255, 0.08)`). Avoid flat `#000000` or muddy gray cards.
- Primary accent: Tapbring emerald green (`#10B981` / `#16C47F`) reserved strictly for primary CTAs, live active badges, and verified states.
- Semantic accents: Warm amber/gold for transit/EV/pending; crisp crimson/coral for urgent retrieval requests or destructive alerts; cool sapphire for handover PINs.
- Contrast discipline: Maintain WCAG AA contrast on every label, input, and badge (including Dev/Admin tables and modals).
- Mobile ergonomics & craft: 44x44 px minimum tap targets, consistent radii (`16px-20px` hero cards, `12px` buttons/inputs, pill chips), `font-variant-numeric: tabular-nums` on timers/counters/PINs, and crisp `150ms-250ms` ease-out transitions.
- Async feedback states: Every async button (scan, load, submit, request car) must show a loading spinner, disable repeated taps until settled, and display a clear error/recovery state on failure.
- Trilingual RTL parity (English, Hebrew, Arabic): Use CSS logical properties (`margin-inline`, `padding-inline`, `inset-inline-start`, `text-align: start`). Isolate license plates, phone numbers, and 4-digit handover PINs with `dir="ltr"` and `unicode-bidi: isolate`.

## Cross-Platform Store Guardrails
- Keep `.well-known/assetlinks.json` and `.well-known/apple-app-site-association` intact (do not capture `/privacy`, `/terms`, or `/delete-account`).
- Real-world physical services (valet, car wash, EV charging) use Pay at Venue or third-party processors; flag store policy constraints before introducing any digital-only subscriptions.
