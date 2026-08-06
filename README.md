# SocietyPro — Digital Maintenance & Receipt Management System

A full-stack web application for residential CHS buildings. Manages maintenance billing, payment tracking, PDF receipts, and WhatsApp/email reminders for all 20 flats across 5 floors.

---

## Tech Stack

| Layer     | Technology |
|-----------|-----------|
| Frontend  | React 18 + Vite + Tailwind CSS |
| Backend   | Node.js + Express.js |
| Database  | PostgreSQL 16 |
| PDF       | PDFKit (server-side receipt generation) |
| Payments  | Razorpay integration |
| Email     | Nodemailer (Gmail SMTP) |
| WhatsApp  | Twilio WhatsApp API |
| Deploy    | Docker + Docker Compose + Nginx |

---

## Project Structure

```
societypro/
├── backend/
│   ├── src/
│   │   ├── server.js            # Express entry point
│   │   ├── routes/
│   │   │   ├── auth.js          # Login, register, JWT
│   │   │   ├── dashboard.js     # Building overview API
│   │   │   ├── billing.js       # Bill generation + levies
│   │   │   ├── payments.js      # Cash + Razorpay payments
│   │   │   ├── receipts.js      # PDF receipt download
│   │   │   ├── documents.js     # Document vault
│   │   │   ├── notify.js        # WhatsApp + Email reminders
│   │   │   └── flats.js         # Flat management
│   │   ├── middleware/
│   │   │   └── auth.js          # JWT middleware
│   │   └── utils/
│   │       ├── receiptGenerator.js  # PDFKit receipt builder
│   │       ├── logger.js            # Winston logger
│   │       ├── migrate.js           # Run schema.sql
│   │       └── seed.js              # Demo data seeder
│   ├── config/
│   │   └── db.js                # PostgreSQL pool
│   ├── schema.sql               # Full database schema
│   ├── package.json
│   ├── Dockerfile
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── App.jsx              # Routes
│   │   ├── main.jsx             # Entry point
│   │   ├── index.css            # Tailwind + components
│   │   ├── context/
│   │   │   └── AuthContext.jsx  # Auth state + JWT
│   │   ├── utils/
│   │   │   └── api.js           # Axios instance
│   │   ├── components/
│   │   │   ├── Layout.jsx       # Sidebar navigation
│   │   │   └── FlatModal.jsx    # Flat detail + actions
│   │   └── pages/
│   │       ├── LoginPage.jsx
│   │       ├── RegisterPage.jsx
│   │       ├── DashboardPage.jsx    # Floor grid + metrics
│   │       ├── BillingPage.jsx      # Bill generation + levies
│   │       ├── PaymentsPage.jsx     # Transaction log
│   │       ├── DocumentsPage.jsx    # Document vault
│   │       ├── NotifyPage.jsx       # Send reminders
│   │       ├── ResidentPortalPage.jsx
│   │       └── ReceiptsPage.jsx
│   ├── package.json
│   ├── vite.config.js
│   ├── tailwind.config.js
│   ├── Dockerfile
│   └── nginx.conf (inside container)
├── docker-compose.yml
├── nginx.conf                   # Nginx reverse proxy config
└── .env.production              # Production env template
```

---

## Quick Start (Local Development)

### Prerequisites
- Node.js 18+
- PostgreSQL 14+

### 1. Clone and install

```bash
# Backend
cd backend
cp .env.example .env          # Fill in your DB and other values
npm install

# Frontend
cd ../frontend
npm install
```

### 2. Setup database

```bash
# Create database
createdb societypro

# Run schema
cd backend
npm run db:migrate

# Seed demo data (creates admin + 20 residents)
npm run db:seed
```

### 3. Start servers

```bash
# Terminal 1 — Backend
cd backend
npm run dev          # runs on http://localhost:5000

# Terminal 2 — Frontend
cd frontend
npm run dev          # runs on http://localhost:3000
```

### Demo Login Credentials

| Role     | Email                          | Password  |
|----------|-------------------------------|-----------|
| Admin    | admin@sunriseheights.in       | admin1234 |
| Resident | resident302@example.com       | res1234   |

---

## Production Deployment with Docker

### 1. Install Docker and Docker Compose on your server

```bash
# Ubuntu / Debian
sudo apt update
sudo apt install -y docker.io docker-compose-plugin
sudo systemctl enable --now docker
```

### 2. Configure environment

```bash
cp .env.production .env
nano .env      # Fill in all required values
```

### 3. Deploy

```bash
docker compose up -d --build
```

The app runs on **port 80**. Access at `http://your-server-ip`.

### 4. Apply schema and seed (first run only)

```bash
docker compose exec api npm run db:migrate
docker compose exec api npm run db:seed
```

### 5. HTTPS with Let's Encrypt (optional but recommended)

```bash
sudo apt install -y certbot
sudo certbot certonly --standalone -d your-domain.com

# Update nginx.conf to add SSL block, then:
docker compose restart frontend
```

---

## API Endpoints Reference

### Auth
| Method | Endpoint              | Description          | Auth     |
|--------|-----------------------|----------------------|----------|
| POST   | /api/auth/register    | Register resident    | —        |
| POST   | /api/auth/login       | Login (get JWT)      | —        |
| GET    | /api/auth/me          | Get current user     | Required |

### Dashboard
| Method | Endpoint              | Description               | Role  |
|--------|-----------------------|---------------------------|-------|
| GET    | /api/dashboard        | Building summary + flats  | Admin |

### Billing
| Method | Endpoint                  | Description            | Role  |
|--------|---------------------------|------------------------|-------|
| GET    | /api/billing/cycles       | All billing cycles     | Any   |
| POST   | /api/billing/generate     | Generate 20 bills      | Admin |
| GET    | /api/billing/:id/bills    | Bills for a cycle      | Any   |
| POST   | /api/billing/levies       | Add special levy       | Admin |
| DELETE | /api/billing/levies/:id   | Remove levy            | Admin |

### Payments
| Method | Endpoint                      | Description               | Role      |
|--------|-------------------------------|---------------------------|-----------|
| GET    | /api/payments                 | All/own payments          | Any       |
| POST   | /api/payments/cash            | Record offline payment    | Admin     |
| POST   | /api/payments/razorpay/order  | Create Razorpay order     | Any       |
| POST   | /api/payments/razorpay/verify | Verify + record payment   | Any       |

### Receipts
| Method | Endpoint                    | Description       | Role |
|--------|-----------------------------|-------------------|------|
| GET    | /api/receipts               | All/own receipts  | Any  |
| GET    | /api/receipts/:id/download  | Download PDF      | Any  |

### Notifications
| Method | Endpoint            | Description          | Role  |
|--------|---------------------|----------------------|-------|
| POST   | /api/notify/email   | Send email reminder  | Admin |
| POST   | /api/notify/whatsapp| Send WhatsApp msg    | Admin |
| GET    | /api/notify/logs    | Reminder history     | Admin |

### Documents
| Method | Endpoint          | Description       | Role  |
|--------|-------------------|-------------------|-------|
| GET    | /api/documents    | List documents    | Any   |
| POST   | /api/documents    | Upload document   | Admin |
| DELETE | /api/documents/:id| Delete document   | Admin |

---

## Flat Numbering Convention

```
Flat Number = (Floor × 100) + Unit

Floor 1: 101, 102, 103, 104
Floor 2: 201, 202, 203, 204
Floor 3: 301, 302, 303, 304
Floor 4: 401, 402, 403, 404
Floor 5: 501, 502, 503, 504
```

---

## Features Summary

- **Admin Dashboard** — Visual 5-floor grid with colour-coded flat status (Green/Red/Amber)
- **Billing Engine** — One-click bill generation for all 20 flats + special levies (flat/floor/all scope)
- **Payment Recording** — Cash/cheque/NEFT and online Razorpay payments
- **PDF Receipts** — Auto-generated with unique serial number (RCP-302-0625-001 format)
- **Document Vault** — Upload and categorise PDFs by type and month/year
- **WhatsApp Reminders** — Twilio-powered per-flat or bulk reminders
- **Email Reminders** — HTML email via Gmail SMTP
- **Resident Portal** — Residents see only their own flat, payment history, and receipts
- **Authentication** — JWT-based with role separation (admin vs resident)
- **Responsive** — Works on mobile, tablet, and desktop

---

## Customisation

| What to change | Where |
|---------------|-------|
| Building name | `frontend/index.html`, `Layout.jsx`, `receiptGenerator.js` |
| Number of floors/flats | `schema.sql` INSERT seeds + `RegisterPage.jsx` flat options |
| Base maintenance amount | `BillingPage.jsx` default + `seed.js` |
| Receipt design | `backend/src/utils/receiptGenerator.js` |
| Email template | `backend/src/routes/notify.js` `buildEmailHTML()` |
| Colour theme | `frontend/tailwind.config.js` brand colours |

---

## License
MIT — Free to use and modify for your housing society.
