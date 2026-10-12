# Spider Sports POS

A small, maintainable point-of-sale system built with the MERN stack. This repository is being developed in independently verifiable stages for a university project.

## Stage 1: foundation

The current stage includes:

- A Vite + React client with a responsive dashboard shell.
- A separate Express API with a `/api/health` endpoint.
- A shared visual foundation for navigation, cards, panels, states, focus styles, and responsive layouts.
- Honest empty and unavailable data states; no business data is mocked.
- Basic client and server tests, ESLint configuration, and a production build.

MongoDB, products, checkout, inventory, and sales are intentionally not implemented yet.

## Requirements

- Node.js 20.19+ (Node.js 22 LTS is recommended)
- npm 10+

## Setup

```bash
git clone <repository-url>
cd pos-system
npm install
cp .env.example .env
```

The example environment file contains local development values only. Do not put MongoDB credentials in the client or commit a real `.env` file.

## Run the project

Run both applications with one command:

```bash
npm run dev
```

Or run them separately:

```bash
npm run dev --workspace server   # API: http://localhost:5000
npm run dev --workspace client   # UI: http://localhost:5173
```

The client reads `VITE_API_URL` and defaults to `http://localhost:5000/api`. The server reads `PORT` and `CLIENT_ORIGIN`.

## Checks

```bash
npm test
npm run lint
npm run build
```

## Stage 1 verification

1. Open `http://localhost:5173`.
2. Confirm the dashboard displays the responsive shell and explicitly shows that business data is not available yet.
3. Confirm the status pill changes to **API connected** while the server is running.
4. Stop the server and refresh the client to confirm it shows **API unavailable** rather than fake data.
5. Resize the browser to check the collapsible mobile navigation and responsive metric layout.
