# The Flame Threat Database

**Villain Intelligence & Threat Analysis Platform**
DEV OR DIE · Web Development Track · Problem Statement 02 · Team **CodeNeurons**

A secure, searchable intelligence repository for the Fantastic Four. Investigators record villain profiles and field intelligence, analysts classify each threat from Low to Critical with a reason, and incidents are linked to the villains involved, so connections become visible.

## Team
| Name | Registration No. | Role |
|---|---|---|
| Piyush Chothani | 20255060 | Team Leader |
| Nitish Mittal | 20255057 | Member |
| Jatin Kumawat | 20255043 | Member |
| Aayush Gopalka | 20255001 | Member |

## Features
- Secure login with roles (analyst, administrator) using JWT
- Villain profiles: name, picture, abilities, affiliations, last known location, status
- Intelligence reports: sightings and eyewitness accounts
- Threat classification (Low to Critical) with a mandatory reason and full history
- Incident linking between incidents and villains
- Search and filters by name, ability, location, level and status, with full profile history
- Includes map from leaflet.js to show location of villains in real map

## Tech Stack
| Layer | Technology |
|---|---|
| Frontend | React, Tailwind CSS, leaflet.js |
| Backend | Node.js, Express, REST APIs, JWT |
| Database | PostgreSQL |
| Tools | Git & GitHub, Postman, VS Code, Figma |

## Project Structure
```
flame-threat-database/
├── server/     # Express + PostgreSQL backend (API docs in server/README.md)
├── client/     # React frontend (to be added)
├── docs/       # Abstract and project documents
├── README.md
└── .gitignore
```

## Getting Started
### Prerequisites
Node.js 18+, PostgreSQL, Git.

### Run the backend
```bash
cd server
npm install
cp .env.example .env     # fill in DATABASE_URL and JWT_SECRET
npm run db:init          # create tables
npm run seed             # create the first administrator
npm run dev              # http://localhost:5000
```
See [server/README.md](server/README.md) for the full API list.

## Team Workflow
- Never commit directly to `master`. Create a branch such as `feature/villain-profiles`.
- Open a Pull Request and have a teammate review it before merging.
- Never commit `.env`. Share settings through `.env.example`.

## Credits
Built with open-source libraries: Express, node-postgres (pg), jsonwebtoken, cors, dotenv, nodemon.
