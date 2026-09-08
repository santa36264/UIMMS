# UIMMS — University Internship Management and Monitoring System

Production-oriented foundation for a University Internship Management and Monitoring System (**UIMMS**), intended for one university. The system will manage the complete internship lifecycle for students: placement, organization/company management, supervisors, digital logbook, weekly reports, attendance, evaluations, defense, grading, notifications, dashboards, analytics, and audit trails.

> **Stage 01 status:** Project foundation only. No internship business features are implemented yet.

## Technology Stack

| Layer     | Technology                                          |
| --------- | --------------------------------------------------- |
| Frontend  | React, React Router, Zustand, Axios, Tailwind CSS, Vite |
| Backend   | Node.js, Express, Prisma ORM, MySQL, JWT (later), Zod (later), Multer (later) |
| Database  | MySQL (via Prisma)                                  |
| API style | REST, versioned under `/api/v1`                     |

## Architecture

```
UIMMS/
├── client/   # React frontend (Vite)
└── server/   # Express backend (Prisma + MySQL)
```

A single root project manages both workspaces. Frontend and backend are kept clearly separated.

## Prerequisites

- Node.js **>= 18** (tested on Node 24)
- npm
- A running **MySQL** server (MySQL 8 / MariaDB 10.4+)

## Installation

```bash
npm install          # installs all workspaces (client + server)
```

## Environment Configuration

Create environment files from the provided examples. Never commit real `.env` files.

### Backend (`server/.env`)

Copy `server/.env.example` to `server/.env` and adjust values:

```bash
# server/.env
DATABASE_URL="mysql://USER:PASSWORD@localhost:3306/uimms"
PORT=5000
NODE_ENV=development
FRONTEND_URL=http://localhost:5173
```

Refer to `server/.env.example` for the full set of variables (including JWT placeholders).

### Frontend (`client/.env`)

Copy `client/.env.example` to `client/.env`:

```bash
# client/.env
VITE_API_BASE_URL=http://localhost:5000/api/v1
```

> `.env*` files are ignored by git. Only `.env.example` files are committed.

## Running the Application

From the root directory:

```bash
npm run dev            # starts both frontend (5173) and backend (5000)
```

Or individually:

```bash
npm run dev:server     # backend only
npm run dev:client     # frontend only
```

- Frontend: http://localhost:5173
- Backend health: http://localhost:5000/api/v1/health

## Prisma / Database

```bash
npm run prisma:generate   # generate the Prisma client
npm run prisma:migrate    # create & apply a migration
npm run prisma:studio     # open Prisma Studio
```

Verify the database connection (no models needed yet):

```bash
npx prisma migrate status -w server   # validates schema + DB connection
```

> In Stage 01 the Prisma schema defines only the datasource and generator. No business tables exist yet; the full database schema is designed in a dedicated later stage.

## Development Commands

| Command                     | Purpose                              |
| --------------------------- | ------------------------------------ |
| `npm run dev`               | Run frontend + backend together      |
| `npm run dev:server`        | Run backend only                     |
| `npm run dev:client`        | Run frontend only                    |
| `npm run build`             | Build the frontend                   |
| `npm run prisma:generate`   | Generate Prisma client               |
| `npm run prisma:migrate`    | Apply a Prisma migration             |

## Documentation

See the [`docs/`](docs/) folder for requirements, architecture, database, API, security, UI, testing, and decision records. These are placeholders in Stage 01 and will be filled in as the system is developed incrementally.

## Status Key

- `CONFIRMED` — a requirement confirmed by the university.
- `PROPOSED` — a suggestion awaiting confirmation.
- `CONFIGURABLE` — a value that must be configurable in production.
- `NEEDS UNIVERSITY CONFIRMATION` — a business rule that requires university input.
