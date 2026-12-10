# TaskFlow — Full-Stack Task Management Application

A full-stack task management web application built with **Node.js**, **Express**, **SQLite (`node:sqlite`)**, **WebSockets (`ws`)**, and **modern vanilla HTML/CSS/ES Modules**.

## Features

- **Authentication & Session Management**: Sign up, sign in, and sign out using `crypto.scrypt` password hashing and `HttpOnly`, `SameSite=Lax` HMAC-signed session cookies backed by a `sessions` table in SQLite.
- **Role & Ownership Authorization**:
  - **Private tasks**: Visible and editable only by the creating user.
  - **Team-shared tasks**: Visible to all signed-in users; editable/deletable by the owner or an `admin`.
- **Full Task CRUD + Filtering**: Create, view (Kanban Board & List Table views), edit, move status (drag-and-drop or button controls), and delete with confirmation modal. Filter by search query, scope (`All`, `My private`, `Team shared`), priority, and status.
- **Real-Time WebSocket Sync**: Authenticated WebSocket server (`noServer` upgrade with `Origin` and cookie verification) broadcasts `task:created`, `task:updated`, and `task:deleted` events across tabs and teammates.
- **Responsive & Accessible UI**: Supports mobile & desktop viewports, System/Light/Dark color schemes, native `<dialog>` modals, `popover="manual"` toast notifications, and `:user-invalid` + `aria-invalid` accessible validation.

## Project Structure

```
taskflow-app/
├── package.json
├── server/
│   ├── index.js         # HTTP + Express + CSP/security headers + static serving
│   ├── db.js            # SQLite schema initialization & demo seed data
│   ├── auth.js          # scrypt hashing, HMAC session tokens, auth middleware
│   ├── ws.js            # Origin-checked, cookie-authenticated WebSocket hub
│   └── routes/
│       ├── auth.js      # POST /register, /login, /logout, GET /me
│       └── tasks.js     # GET/POST/PATCH/DELETE /api/tasks
├── public/
│   ├── index.html
│   ├── styles.css
│   └── js/
│       ├── api.js
│       ├── app.js
│       ├── theme.js
│       ├── validation.js
│       └── ws.js
└── tests/
    └── app.test.js      # Integration tests for auth, CRUD, RBAC, and WebSockets
```

## Host as a Mobile App on GitHub Pages (Recommended)

The root of this repository (`index.html`, `styles.css`, `manifest.webmanifest`, `sw.js`, `icon.svg`, and `js/`) is a standalone **Progressive Web App (PWA)** that runs directly on **GitHub Pages** with offline support and `localStorage` persistence:

1. Push this repository to GitHub (`git push origin main`).
2. Open your repository on GitHub → **Settings** → **Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**, select `main` and `/ (root)`, and click **Save**.
4. Open the published `https://<username>.github.io/<repo>/` URL on your mobile phone:
   - **Android (Chrome)**: Tap **Install App** in the header (or browser menu → **Add to Home screen**).
   - **iPhone (Safari)**: Tap **Share** → **Add to Home Screen**.
5. Use **Export** / **Import** in the header to back up or move your tasks between devices as JSON.

## Getting Started (Optional Local Server Mode)

```sh
npm install
npm start
```

Open `http://localhost:3000`. Two demo accounts are seeded automatically on first launch (or you can register a new account):
- **murugan (Member)**: `alex@taskflow.dev` / `TaskFlow!2026`
- **ganesh (Admin)**: `maya@taskflow.dev` / `TaskFlow!2026`

## Using on Another Laptop or Mobile Phone

### Option 1: Same Wi-Fi / Local Network (LAN)

1. Start the server on this computer (`npm start`).
2. Check the terminal output for the `Network:` URL (for example, `http://192.168.1.50:3000`).
3. If prompted by Windows Defender Firewall, allow Node.js on **Private networks** (or allow inbound TCP port `3000`).
4. Connect your other laptop and mobile phone to the **same Wi-Fi** and open the `Network:` URL in their browser.
   - Sign in with the same account to see your personal + team tasks synced in real time, or create a separate account to collaborate on team tasks.

### Option 2: Anywhere (Different Network / Mobile Data)

- **Quick Tunnel from this PC**: Expose port `3000` over HTTPS using [Cloudflare Tunnel](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/do-more-with-tunnels/trycloudflare/) (`cloudflared tunnel --url http://localhost:3000`) or [ngrok](https://ngrok.com/) (`ngrok http 3000`), or connect your devices privately with [Tailscale](https://tailscale.com/).
- **Always-On Cloud Hosting**: Deploy the Node app to a host such as Render, Railway, or Fly.io with a persistent disk for SQLite.

Supported environment variables:
- `PORT` (default `3000`)
- `HOST` (optional bind address; defaults to all interfaces)
- `DB_PATH` (default `./data/taskflow.db`; set to a persistent volume path when hosting)
- `SESSION_SECRET` (optional 32+ char HMAC secret; auto-generated and saved in SQLite if omitted)
- `ALLOWED_ORIGINS` (optional comma-separated extra WebSocket origins if behind a custom proxy)

## Running Tests

```sh
npm test
```
