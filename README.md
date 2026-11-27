# StudyVault — Your Academic Universe

**Save • Organize • Study Smart**

StudyVault is a local-first, offline-capable personal academic resource management web application built with **React, Vite, TypeScript, Tailwind CSS**, **IndexedDB**, and **Firebase (Authentication, Cloud Firestore, Firebase Storage)**.

## Features

- **Cosmic Glass Themes:** Six live-switchable themes (**Starlight Minimal** default, **Galaxy Night**, **Aurora Dream**, **Nebula Pro**, **Purple Horizon**, and **Cosmic Slate**) plus six **Color Variants** subject/accent swatches.
- **Academic Organization:** Flexible `Academic Year → Semester → Subject → Resource` hierarchy with reorder, archive, and restore support (archiving never deletes resources).
- **Quick Save & Universal Inbox:** Multi-file upload (up to 50 MB), drag-and-drop, automatic file & link detection (PDFs, images, slides, docs, notes, YouTube, ChatGPT, Gemini, web URLs), last-used subject memory, and bulk Inbox triage.
- **Subject Workspace & Resource Viewer:** Unit-wise grouping, list/grid views, sorting, filtering, drag-and-drop unit reassignment, in-app PDF.js viewer (zoom & pagination), image zoom & gallery navigation, inline note editing, and subject revision tasks.
- **Offline-First & Global Search:** Local IndexedDB binary & metadata caching, offline mutation/upload queue with timestamp-based conflict detection, and offline global search across titles, filenames, subjects, tags, notes, and extracted PDF text.
- **PWA & Web Share Target:** Installable manifest (`public/manifest.webmanifest`) and service worker (`public/sw.js`) supporting shared links/files via `/share-target`.

## Getting Started

1. Install dependencies:
   ```bash
   npm install
   ```
2. Run locally:
   ```bash
   npm run dev
   ```
3. Run tests and production typecheck/build:
   ```bash
   npm test
   npm run build
   ```

## Connecting Firebase (Authentication, Firestore & Storage)

Without Firebase credentials, StudyVault runs in a clearly separated **Local Browser Workspace (IndexedDB Only)** mode without claiming cloud sync.

To enable Google Sign-In and multi-device cloud synchronization:

1. Create a Firebase project in the [Firebase Console](https://console.firebase.google.com/).
2. Enable **Authentication → Sign-in method → Google**.
3. Create a **Cloud Firestore** database and **Firebase Storage** bucket.
4. Copy `.env.example` to `.env` and fill in your Firebase Web App credentials:
   - `VITE_FIREBASE_API_KEY`
   - `VITE_FIREBASE_AUTH_DOMAIN`
   - `VITE_FIREBASE_PROJECT_ID`
   - `VITE_FIREBASE_STORAGE_BUCKET`
   - `VITE_FIREBASE_MESSAGING_SENDER_ID`
   - `VITE_FIREBASE_APP_ID`
5. Deploy the provided security rules and composite indexes:
   - `firebase/firestore.rules`
   - `firebase/storage.rules`
   - `firebase/firestore.indexes.json`

## PWA & Web Share Target Limitations

- **Installability & Share Target:** Sharing files/URLs directly from Android apps (such as WhatsApp, Chrome, or YouTube) into StudyVault via the OS share sheet requires installing the StudyVault PWA over HTTPS in a Chromium-based browser on Android (or desktop Chrome/Edge where supported).
- **WhatsApp Workflow:** Browsers cannot automatically read WhatsApp chats. Save/share files or links from WhatsApp using the system Share sheet or upload them via Quick Save.
- **iOS Safari:** Safari does not currently support the Web Share Target API for installed PWAs; users on iOS can save materials via Quick Save inside the app.
- **External Links:** YouTube, ChatGPT, and Gemini URLs are stored as bookmarks/references and require an internet connection to open the external conversation or video.
