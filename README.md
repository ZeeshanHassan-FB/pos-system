# Spider Sports POS

A point-of-sale and inventory management web app built with the MERN stack (MongoDB, Express, React, and Node.js) for Spider Sports.

## What's included

- **Authentication & roles:** Session-based sign-in with `admin` and `cashier` roles.
- **Dashboard & Admin Desk:** Daily revenue, sales count, low-stock alerts, and recent activity.
- **Catalog:** Product and category management with barcode/SKU validation.
- **Billing & receipts:** POS checkout with tax/discount support, payment tracking, and printable thermal receipts.
- **Sales & returns:** Transaction history and item returns that automatically restore stock.
- **Inventory & purchasing (Admin):** Stock movement audit log, supplier list, and purchase orders (`draft` to `received`).
- **Store settings (Admin):** Shop name, currency, tax rate, receipt footer, and staff account management.

## Requirements

- Node.js 20.19+ (Node.js 22 LTS recommended)
- npm 10+
- MongoDB Atlas cluster or local MongoDB replica set (transactions are used for checkout and stock updates)

## Setup

```bash
git clone <repository-url>
cd pos-system
npm install
cp .env.example .env
```

Update `.env` with your `MONGODB_URI`. Keep real credentials out of Git and never put `MONGODB_URI` in client `VITE_*` variables.

To create the first admin account:

```bash
ADMIN_USERNAME=admin \
ADMIN_DISPLAY_NAME="Store Admin" \
ADMIN_PASSWORD="your-password" \
npm run create-admin --workspace server
```

## Run the project

Run both client and server together:

```bash
npm run dev
```

Or run them separately:

```bash
npm run dev --workspace server   # API: http://localhost:5000
npm run dev --workspace client   # UI:  http://localhost:5173
```

## Checks

```bash
npm test
npm run lint
npm run build
```

## Deploying (Vercel or Netlify)

The frontend (`client/`) can be deployed to Vercel or Netlify while the Express API (`server/`) runs on a Node host (Render, Railway, Fly.io, etc.):

- **Build command:** `npm run build --workspace client`
- **Output / Publish directory:** `client/dist`
- **Frontend environment variable:** set `VITE_API_URL` to your backend URL (e.g. `https://your-api.example.com/api`).
- **SPA routing:** configure a rewrite so all routes (`/*`) serve `/index.html`.
- **Backend environment variables:** set `CLIENT_ORIGIN` to your Vercel/Netlify URL, and when frontend and backend are on different domains over HTTPS, set `AUTH_COOKIE_SECURE=true`, `AUTH_COOKIE_SAMESITE=None`, and `TRUST_PROXY=1`.
