# Folio

A private ledger that stays in the browser. It keeps messages, view-once files, and status notes you add on this device. It does not sign into WhatsApp, and it does not send read receipts.

Live site, once GitHub Pages is enabled: [tajoor621.github.io/Folios621](https://tajoor621.github.io/Folios621/)

## What it does

| Panel | Behavior |
|---|---|
| Ledger | Stores a message as soon as it arrives. A later revoke keeps the text and marks it recovered. |
| Once | Saves a view-once item before any receipt. A re-upload is one tap, and the rate limit can refuse it. |
| Status | Opening a status is local only. Nothing is marked seen on a server. |
| Desk | Session lock, phone mode, receipt policy, and the rate limit. |

An unofficial WhatsApp client can get an account restricted or banned. Folio shows that notice before the ledger opens. Use a spare number for any real unofficial client. This app is not that client.

## Rules that stay on

- The rate limit defaults to 2 requests a second and 30 a minute. It can be tightened. It cannot be turned off or raised past that cap.
- Receipts are never sent. The default policy is "never". "After save" only sets a local flag, and only after the file is already in the sandbox.
- Notification listening works as a supplement on Android, and only for a row that was already stored. It is unsupported on iOS.
- If the session is offline when a message first arrives, that message is not recovered later.
- If the archive is not writable, the new item is refused and an alert is raised. It is not stored quietly.

## Run it locally

```bash
npm install
npm run dev
```

The dev app listens on port 8080.

The GitHub Pages build is a static copy of the same ledger:

```bash
npx vite build --config vite.pages.config.ts
```

Output is written to `pages-dist/`. Pushing to `main` runs `.github/workflows/pages.yml`, which builds that site and deploys it with GitHub Actions. In the repository settings, set Pages to **GitHub Actions**.

## Layout

- `src/components/folio/` — the ledger interface
- `src/lib/folio/` — archive, revoke, view-once, status, and rate-limit rules
- `pages/` — static entry used for GitHub Pages
- `src/lib/folio/engine.test.ts` — checks for those rules

```bash
node --experimental-strip-types --test src/lib/folio/engine.test.ts
```
