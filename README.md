# Rvision Casino (Manus build)

Virtual play-money casino imported from a Google AI Studio export and migrated
from Firebase to Manus-managed login + MySQL. See `architecture.md` and
`requirements.md` for the full migration notes.

## Run locally (Manus sandbox)

```bash
npm install
npm run dev   # http://localhost:3000 (API + Vite SPA)
```

## Build / production

```bash
npm run build
npm start     # serves dist/ + /api on PORT (default 3000)
```

Published via the project Dockerfile (container deploy, health at `/api/health`).
Guest play works entirely from localStorage; sign-in syncs the wallet to MySQL.
