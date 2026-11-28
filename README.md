# SupplySphere — Manufacturing & Supply Chain Management

A full-stack educational implementation aligned with the 15-assessment SupplySphere brief.

## Stack
- Frontend: Next.js App Router, React, TypeScript, Tailwind CSS
- Core API: Node.js, Express, Prisma
- Database: PostgreSQL
- Planning/analytics: Python, FastAPI, Pydantic
- Cache/jobs: Redis and BullMQ
- Testing: Vitest, Supertest, pytest
- DevOps: Docker Compose, GitHub Actions
- API docs: OpenAPI and Postman collection

## Quick start (Docker)
1. Install Docker Desktop and Git.
2. Copy `.env.example` to `.env`.
3. Run `docker compose up --build`.
4. Open:
   - Frontend: http://localhost:3000
   - Express API: http://localhost:4000/api/health
   - FastAPI docs: http://localhost:8000/docs
   - Express Swagger: http://localhost:4000/api-docs
5. Seed data is loaded by the API container at startup.

Demo login:
- Email: `admin@suplysphere.local`
- Password: `SupplySphere123!`

## Local development
### Prerequisites
Node.js 20+, npm 10+, Python 3.11+, PostgreSQL 16+, Redis 7+.

### API
```bash
cd apps/api
cp ../../.env.example .env
npm install
npx prisma generate
npx prisma migrate dev --name init
npm run seed
npm run dev
```

### Web
```bash
cd apps/web
npm install
npm run dev
```

### Python service
```bash
cd services/planning
python -m venv .venv
# Windows: .venv\Scripts\activate
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

## Tests
```bash
cd apps/api && npm test
cd apps/web && npm test
cd services/planning && pytest
```

## Main modules
Dashboard, suppliers, purchase orders, goods receipts, inventory, warehouses, items, bills of materials, work orders, production batches, quality inspections, dispatches, users and reports.

## Important implementation notes
- The core Express API owns transactional business data in PostgreSQL.
- FastAPI is a separate planning/analytics service. It receives validated inputs and does not own the authoritative inventory ledger.
- Inventory movements are append-only ledger entries. Current stock is calculated from movements.
- Work-order material reservation is transactional and checks available stock before reservation.
- JWT authentication and role checks are enforced in the API. The demo account is for local evaluation only.
- The supplier and shipping connectors are sandbox/mock adapters. Replace their adapters and configure credentials before any real integration.
- Email, real carrier label purchasing, cloud hosting, DNS, HTTPS certificates, and production secrets require your own provider accounts and credentials.
- This is an educational reference implementation. Conduct security, load, backup/restore and domain review before production use.

## Assessment mapping
1. Frontend: dashboard and module screens.
2. Backend: REST CRUD and workflow endpoints.
3. Database: relational Prisma schema and migrations.
4. Authorization: JWT, roles and protected routes.
5. MRP: FastAPI material requirements endpoint.
6. Analytics: FastAPI KPI endpoints.
7. Production workflow: reserve, release, consume, output and quality states.
8. Integrations: mock supplier/shipping adapters, CSV import/export and barcode field.
9. Docker: multi-service Compose stack with health checks and persistent database.
10. Git governance: CODEOWNERS and PR template.
11. CI/CD: GitHub Actions quality pipeline.
12. Testing: API, frontend and planning tests.
13. API docs: OpenAPI and Postman collection.
14. Deployment: Docker production-oriented compose profile and deployment notes.
15. Incident simulation: runbook and sample incident scenarios.

## Useful commands
```bash
docker compose up --build
docker compose down
docker compose down -v   # deletes local database volume
docker compose exec api npm run seed
docker compose exec api npx prisma migrate deploy
```
