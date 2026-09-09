# UIMMS Component Diagram

Stage 03 — System Architecture & Technical Design.

This document shows the runtime components of UIMMS and how they connect.
It reflects the implemented Stage 01/02 structure and the architecture defined in
[architecture.md](/docs/architecture.md).

## Component Diagram

```mermaid
graph TB
    subgraph Client["React PWA (client/)"]
        UI["Pages & Components<br/>(React)"]
        ST["Zustand Stores"]
        AX["Axios Service Layer<br/>(api.js + domain API modules)"]
        RT["React Router"]
        UI --> ST
        UI --> AX --> RT
    end

    subgraph Server["Node.js + Express API (server/)"]
        MW["Middleware<br/>helmet · CORS · morgan · errorHandler · notFound"]
        RT2["Routes (/api/v1)<br/>health + domain modules"]
        CT["Controllers (thin)"]
        SV["Services (business rules)<br/>DocumentService · NotificationService<br/>EmailService · PdfService · EvaluationService"]
        VLD["Zod Validators"]
        AU["AuthN/AuthZ (later stage)<br/>JWT · RBAC · ownership checks"]
        PR["Prisma ORM (getPrisma())"]
        MW --> RT2 --> CT --> SV
        CT --> VLD
        CT --> AU
        SV --> PR
    end

    subgraph DB["MySQL (MariaDB) — uimms"]
        TABLES["34 tables / 17 enums<br/>(Stage 02 schema)"]
        PR --> TABLES
    end

    subgraph Ext["External / Supporting"]
        EMAIL["Email provider<br/>(Nodemailer — later)"]
        SMS["SMS provider<br/>(optional/configurable — later)"]
        FS["File storage<br/>(local now, object storage later)"]
        PDF["PDF generation<br/>(PdfService)"]
        QR["QR verification<br/>(public endpoint + support letter)"]
    end

    UI -->|"HTTPS / REST (JSON)"| RT2
    SV -.-> EMAIL
    SV -.-> SMS
    SV -.-> FS
    SV -.-> PDF
    QR -.-> Server
```

## Component Responsibilities

| Component | Responsibility |
| --------- | -------------- |
| **React PWA** | Presentation, client state, routing, API calls, offline sync (later). |
| **Routes (`/api/v1`)** | Versioned endpoint definitions and URL structure. |
| **Middleware** | Request ID/logging, security headers (helmet), CORS, JSON parsing, centralized error handling, 404. |
| **Controllers** | Thin: parse request, validated data in, service result out. |
| **Services** | Business rules (placement lifecycle, assignment, evaluation, document, notification). |
| **Zod Validators** | Request validation (body/query/params/headers) before business logic. |
| **AuthN/AuthZ** | JWT authentication + role/permission/ownership authorization (later stage). |
| **Prisma ORM** | Single shared `PrismaClient` via `server/src/config/db.js` `getPrisma()`. |
| **MySQL** | Relational store — 34 tables created by Stage 02 migration. |
| **Email / SMS** | Optional external providers behind `NotificationService`/`EmailService`/`SmsService`. |
| **File storage** | Abstracted via `StorageProvider` (local initially). |
| **PdfService** | Isolated official-document generation. |
| **QR verification** | Public endpoint verifying support-letter tokens (no university account required). |
| **Audit logging** | Append-only `AuditLog` + leveled application logger. |

## Current Implementation vs Design

| Layer | Implemented (Stage 01/02) | Designed (Stage 03) |
| ----- | -------------------------- | ------------------- |
| Express app | ✅ helmet, CORS, morgan, JSON, error/404 | — |
| Routes | ✅ `/api/v1/health` | ✅ domain module map (§5 of architecture.md) |
| Controllers | 🟡 `healthController` (pattern) | ✅ domain controllers (later stages) |
| Services | ✅ `README` placeholder pattern | ✅ service layer design |
| Validators | ⬜ placeholder | ✅ Zod validation strategy |
| AuthN/AuthZ | ⬜ not implemented | ✅ JWT + RBAC design |
| Prisma | ✅ client generated + migration applied | ✅ single accessor (`getPrisma()`) |
| Database | ✅ 34 tables / 17 enums | ✅ normalized (Stage 02) |
| External providers | ⬜ not implemented | ✅ abstracted interfaces |

Legend: ✅ present · 🟡 minimal pattern · ⬜ deferred to a later stage.

The diagrams in this document match the actual project structure. See the
[architecture documentation](/docs/architecture.md) and [Stage 02 database ERD](/docs/erd.md).