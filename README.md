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

## Getting Started

```sh
npm install
npm start
```

Open `http://localhost:3000`. Two demo accounts are seeded automatically on first launch (or you can register a new account):
- **Alex Rivera (Member)**: `alex@taskflow.dev` / `TaskFlow!2026`
- **Maya Chen (Admin)**: `maya@taskflow.dev` / `TaskFlow!2026`

## Running Tests

```sh
npm test
```
