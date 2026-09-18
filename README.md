# UIMMS — University Internship Management and Monitoring System

A production-oriented foundation for a University Internship Management and Monitoring System (**UIMMS**), designed for managing the complete internship lifecycle within a university. The system handles student placements, company/organization management, supervisors, digital logbooks, weekly reports, attendance, evaluations, defenses, grading, notifications, dashboards, analytics, and audit trails.

**Project Status:** 
*   **Stage 01:** Foundation established.
*   **Stage 02:** Database schema implemented (34 tables, 17 enums, indexes, and relations).
*   **Stage 03:** Architecture & technical design documented.
*   *Note: Business API/UI features land in later stages.*

---

## 🛠️ Technology Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | React, React Router, Zustand, Axios, Tailwind CSS, Vite |
| **Backend** | Node.js, Express, Prisma ORM, MySQL, JWT *(planned)*, Zod *(planned)*, Multer *(planned)* |
| **Database** | MySQL / MariaDB (via Prisma) |
| **API Style** | RESTful, versioned under `/api/v1` |

---

## 📂 Architecture & Project Structure

The project is structured as a monorepo using npm workspaces to keep the frontend and backend clearly separated while managing them from a single root project.

```text
UIMMS/
├── client/          # React frontend (Vite)
│   ├── src/
│   └── .env.example
├── server/          # Express backend (Prisma + MySQL)
│   ├── prisma/      # Database schemas and migrations
│   ├── src/
│   └── .env.example
├── package.json     # Root package managing workspaces
└── README.md
```

---

## ⚙️ Prerequisites

Before getting started, ensure you have the following installed on your local environment:
*   **Node.js** `>= 18` (Tested and verified on Node 24)
*   **npm** (Node Package Manager)
*   A running **MySQL** server (MySQL 8.0+ or MariaDB 10.4+)

---

## 🚀 Installation & Setup

1. **Clone the repository** to your local machine.
2. **Install all dependencies** for both workspaces simultaneously from the root directory:
   ```bash
   npm install
   ```

---

## 🌐 Environment Configuration

Environment configuration files are required for both workspaces. Copy the provided templates and update them with your local credentials.

### 1. Backend Configuration (`server/.env`)
Copy `server/.env.example` to `server/.env` and update your variables:
```bash
# server/.env
DATABASE_URL="mysql://USER:PASSWORD@localhost:3306/uimms"
PORT=5000
NODE_ENV=development
FRONTEND_URL=http://localhost:5173
```
*(Refer to `server/.env.example` for the full set of variables, including JWT placeholders).*

### 2. Frontend Configuration (`client/.env`)
Copy `client/.env.example` to `client/.env`:
```bash
# client/.env
VITE_API_BASE_URL=http://localhost:5000/api/v1
```
> ⚠️ **Important:** `.env` files are ignored by Git. Only edit and commit changes to `.env.example` templates.

---

## 🗄️ Database Management (Prisma)

The Stage 02 schema defines the database structure, compiling **34 tables**, **17 enums**, custom indexes, and foreign key relations. Use the following scripts to manage your database workflow:

```bash
# Generate the Prisma client (can be run from root or server/)
npm run prisma:generate

# Create and apply a database migration
npm run prisma:migrate

# Launch the visual Prisma Studio GUI to view/edit data
npm run prisma:studio

# seed the data in database 
npm run prisma:seed

```

---

## 🏃 Running the Application

You can spin up the full stack or work on individual layers directly from the root directory.

### Start Both Services (Frontend & Backend)
```bash
npm run dev
```
*   **Frontend:** [http://localhost:5173](http://localhost:5173)
*   **Backend Health Check:** [http://localhost:5000/api/v1/health](http://localhost:5000/api/v1/health)

### Start Services Separately
```bash
# Start backend only (Port 5000)
npm run dev:server

# Start frontend only (Port 5173)
npm run dev:client
```
