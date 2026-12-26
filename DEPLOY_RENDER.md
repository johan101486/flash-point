# Deploying Flash Point to Render (Free Tier)

This app runs as a **single Node.js Web Service** serving the React frontend, Express API routes (`/api/*`), and real-time multiplayer WebSockets (`/ws`).

## 1. Push This Project to GitHub
1. Sync or push this workspace to a GitHub repository (public or private).
2. Make sure `render.yaml`, `.node-version`, and `firebase-applet-config.json` are included in the repository.

## 2. Deploy on Render (Blueprint — Recommended)
1. Sign in at [dashboard.render.com](https://dashboard.render.com).
2. Click **New +** → **Blueprint**.
3. Connect your GitHub account and select this repository.
4. Render automatically reads `render.yaml` and configures:
   - **Service Type:** Web Service (`runtime: node`)
   - **Plan:** Free
   - **Build Command:** `rm -f package-lock.json npm-shrinkwrap.json && rm -rf node_modules && npm install --include=dev --no-package-lock && npm run build`
   - **Start Command:** `npm start`
   - **Health Check Path:** `/api/health`
   - **Environment Variables:** `NODE_VERSION=22`, `NODE_ENV=production`
5. Click **Apply** to start the first deploy.
6. When the deploy finishes, copy your live URL (e.g. `https://flash-point-xxxx.onrender.com`).

> **Manual Web Service alternative:** If you choose **New + → Web Service** instead of Blueprint, enter the exact same Build Command, Start Command, Health Check Path, and Environment Variables listed above, and select the **Free** instance type.

> **Why `--include=dev` and removing `package-lock.json` are included:** Vite, Tailwind CSS, and esbuild live in `devDependencies`, so plain `npm install` skips them when `NODE_ENV=production`. Removing any leftover `package-lock.json` prevents old React 15/enzyme dependencies from the original repository from breaking dependency resolution.

## 3. Authorize Your Render Domain in Firebase (Required for Sign-In)
Without this step, Google Sign-In popups will fail with `auth/unauthorized-domain`.

1. Open the [Firebase Console](https://console.firebase.google.com/) and select project **`gen-lang-client-0961089155`**.
2. Go to **Authentication** → **Settings** → **Authorized domains**.
3. Click **Add domain**.
4. Paste your Render hostname **without** `https://` or a trailing slash (e.g. `flash-point-xxxx.onrender.com`).
5. Click **Add**.

## 4. Verify the Live App
1. Visit `https://<your-app>.onrender.com/api/health` — confirm it returns `{"ok":true,"rooms":2}`.
2. Open `https://<your-app>.onrender.com` and test:
   - Google Sign-In & Saved Games (Firestore)
   - Solo mission startup and board assets
   - Multiplayer room creation & live updates across two browser tabs (`wss://<your-app>.onrender.com/ws` connects automatically)

## Free-Tier Notes
- **Idle spin-down:** Free Web Services sleep after ~15 minutes of inactivity. The first visit after sleep takes ~30–60 seconds to wake up.
- **In-memory multiplayer rooms:** Active lobbies live in server memory and reset when the instance sleeps or restarts. Saved games in Firestore are unaffected and can be restored from **Saved Games**.
- **Auto-deploy:** Future pushes to your default GitHub branch automatically rebuild and redeploy on Render.
