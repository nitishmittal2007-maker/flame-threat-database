# Flame Threat Database: Client

React + Vite + Tailwind frontend for the Express/PostgreSQL backend in `../server`.

## Run
```bash
# 1) backend (in /server): npm install, set .env, npm run db:init, npm run seed, npm run seed:demo, npm run dev
# 2) frontend (in /client):
npm install
cp .env.example .env     # VITE_API_URL=http://localhost:5000/api
npm run dev              # http://localhost:5173
```
Log in with the ADMIN_EMAIL / ADMIN_PASSWORD from the server `.env`.
