# Component Vault

A personal library for saving, previewing, organising, reusing and sharing web components.
Vanilla JavaScript (ES modules), Vite, Firebase (Authentication and Firestore only). No UI framework. Runs on the free Firebase Spark plan: no Storage, no Cloud Functions, no billing account.

The visual identity and the device-frame preview come from `demo.html`: dark layered surfaces, purple accent, desktop/tablet/phone frames, separate full-screen site preview.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # production build in dist/
npm run preview    # serve dist/ locally
npm run check      # static check that every import resolves and is exported
```

Without Firebase configuration the app runs in **local mode**: everything works and is stored in IndexedDB in this browser, except accounts, cloud sync and sharing, which say so instead of pretending.

## Firebase setup

1. Create a project at <https://console.firebase.google.com>.
2. **Authentication** → Sign-in method → enable **Email/Password** (and **Google** if you want it).
3. **Firestore Database** → create a database (production mode).
4. **Project settings → Your apps → Web app** → register an app and copy the config.
5. `cp .env.example .env.local` and fill in the `VITE_FIREBASE_*` values. Set `VITE_ENABLE_GOOGLE_SIGNIN=true` only if Google is enabled.
6. Deploy the rules:
   ```bash
   npm i -g firebase-tools
   firebase login
   firebase use <your-project-id>      # or: firebase init (choose existing files, do not overwrite rules)
   firebase deploy --only firestore:rules
   ```
7. Authentication → Settings → **Authorized domains**: add your deployment domain (localhost is included).
8. `npm run dev`, create an account, add a component.

`.env.local` is git-ignored. Never commit real credentials. (Firebase web config values are not secrets; the security rules are what protect data.)

### Data model

| Collection | Purpose |
| --- | --- |
| `users/{uid}` | profile fields and `preferences` |
| `components/{id}` | one component: `ownerId, name, description, category, html, css, js, fullDocument, dependencies, assetReferences, isFavourite, createdAt, updatedAt, rev` (plus `deleted` tombstones) |
| `collections/{id}` | `ownerId, name, description, coverImage, componentIds, createdAt, updatedAt, rev` |
| `shares/{token}` | `ownerId, resourceType, resourceId, accessType, createdAt, expiresAt, revokedAt, isActive` |
| `shares/{token}/items/{componentId}` | public snapshot of the shared component(s), no owner information |

Deviation from the PRD sketch: collection membership lives only in `collections.componentIds` (single source of truth) instead of also in `components.collectionIds`, so adding a component to a collection never creates a sync conflict on the component.

### Security

`firestore.rules` enforces ownership server-side. Notable points:

- Private components and collections are readable and writable only by their owner.
- A share is fetchable only by its exact token and only while `isActive`, not revoked and not expired. Listing shares is owner-only. Tokens are 24 random characters.
- Expired, revoked and non-existent links look identical to anonymous visitors (permission denied), so nothing leaks.
- Share snapshots contain component fields only.
- Component code only ever runs in `sandbox="allow-scripts allow-forms allow-popups"` iframes without `allow-same-origin`: no access to the app, cookies, Firebase session or IndexedDB.

**Images:** components reference images by URL (`<img src="https://…">`, CSS `url(...)`). Nothing is uploaded anywhere. Images load in thumbnails, device previews, the full-screen preview and shared pages exactly as they would on a normal site. A host that blocks hotlinking will block them there too.

## How the pieces work

- **Components**: save either a complete HTML document (used as pasted, dependencies added only if missing) or separate HTML/CSS/JS plus dependencies. Put image links directly in your code; they load as-is. The optional asset-links list is only a record included in copies and AI prompts.
- **Device preview**: the iframe really is 1366×768, 1024×768 or 390×844; only the frame is scaled with a CSS transform to fit, so media queries react to the simulated width. Rotate swaps width and height.
- **Full-screen site preview**: independent overlay. The component sits inside a sample website inside a full-window iframe, so it uses the real browser width. The component frame auto-sizes to its content.
- **Copy**: everything, HTML, CSS, JavaScript, and a structured AI prompt.
- **Import / export**: component ZIP, collection ZIP, full-library ZIP and JSON. Imports are validated, duplicates are detected (same id or identical source) and you choose Keep both / Replace / Skip. Nothing is overwritten silently. The ZIP reader and writer are built in; no extra dependency.
- **Sync**: IndexedDB first, then Firestore. Each record carries a revision; pushes use a transaction and a mismatch becomes a visible **conflict** (keep this device / keep cloud / keep both) instead of an overwrite. Deletes sync as tombstones. Offline edits queue and push when the connection returns. The status pill only says "Up to date" after a real server snapshot with nothing pending.
- **Sync button**: the sidebar shows the real state (syncing, synced, failed, offline) and a Sync now button that reconnects and retries. Failed syncs retry automatically.
- **Sharing**: each link can show the live component only, or also a code view (eye and code icons). The owner creates a link with an expiry (never, 24 h, 7 d, 30 d, custom), can revoke at any time, and shared snapshots refresh automatically after the owner's changes sync.
- **Routes** (hash based, so any static host works): `#/dashboard`, `#/library`, `#/favourites`, `#/recent`, `#/collections[/id]`, `#/shared`, `#/settings`, `#/s/<shareId>` (public viewer).

## Account controls (Settings)

Export everything (JSON), export components (ZIP/JSON), import, Sync now, Kill all links, and Delete my account (press and hold 5 seconds, then confirm with your password). Deletion removes all your data and keeps only a minimal record (user ID, username, created and deleted dates). See `SECURITY_AND_COMPLIANCE.md`.

## Deploy

```bash
npm run build
firebase deploy --only hosting     # or upload dist/ to any static host
```

## Project layout

```
index.html  vite.config.js  firebase.json  firestore.rules  .env.example
src/main.js
src/styles/   variables, base, layout, components, pages, animations, responsive
src/pages/    dashboard, library, favourites, recent, collections, shared, settings, publicShare
src/js/       app, router, state, ui, prefs, authDialog, syncDialog
  components/ componentService, componentPreview, componentEditor, componentDetail, componentCards
  collections/ collectionService, collectionDialogs
  sharing/    shareService, shareDialog
  firebase/   firebaseConfig, authService, firestoreService
  storage/    localDatabase, repository, syncService, importExport
  utils/      helpers, clipboard, sanitization, validation, zip
scripts/check-imports.mjs
```
