# Server: The Flame Threat Database

Express + PostgreSQL + JWT backend.

## Setup
1. `npm install`
2. Create a database: `createdb flame_threat_db` (or via pgAdmin)
3. `cp .env.example .env` and fill in `DATABASE_URL` and `JWT_SECRET`
4. `npm run db:init` (creates tables), then `npm run seed` (creates the first administrator)
5. Optional but recommended for demos: `npm run seed:demo` (adds sample villains, reports and incidents)
6. `npm run dev`

## API (all routes except login need `Authorization: Bearer <token>`)
| Method | Route | Who | Purpose |
|---|---|---|---|
| POST | /api/auth/login | anyone | Log in, get JWT |
| GET | /api/auth/me | any user | Current user |
| POST | /api/auth/register | admin | Create analyst/admin account |
| GET | /api/auth/users | admin | List users |
| GET | /api/villains?q=&level=&status=&location= | any user | Search and filter villains |
| POST | /api/villains | any user | Create profile (with threat level + reason) |
| GET | /api/villains/:id | any user | Full profile: threat history, reports, incidents |
| PUT | /api/villains/:id | any user | Update profile fields |
| PUT | /api/villains/:id/threat | any user | Change threat level (reason required) |
| DELETE | /api/villains/:id | admin | Delete villain |
| GET/POST | /api/villains/:id/reports | any user | List / add sighting or eyewitness report |
| DELETE | /api/reports/:id | admin | Delete report |
| GET/POST | /api/incidents | any user | List / create incident (optional villain_ids) |
| GET/PUT | /api/incidents/:id | any user | View (with villains) / edit |
| POST | /api/incidents/:id/villains | any user | Link a villain `{ villain_id }` |
| DELETE | /api/incidents/:id/villains/:villainId | any user | Unlink |
| DELETE | /api/incidents/:id | admin | Delete incident |
| GET | /api/stats | any user | Counts for dashboard |
