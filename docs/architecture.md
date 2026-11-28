# Architecture

```mermaid
flowchart TD
  U[Operations users] --> W[Next.js web application]
  W -->|JWT REST| A[Express API]
  A --> P[(PostgreSQL / Prisma)]
  A --> R[(Redis)]
  A -->|Validated planning requests| F[FastAPI planning and analytics]
  A --> Q[BullMQ workers]
  A --> S[Supplier sandbox adapter]
  A --> C[Shipping sandbox adapter]
```

## Service ownership
- Express + PostgreSQL own users, suppliers, warehouses, items, purchase orders, receipts, inventory ledger, BOMs, work orders, reservations, batches, quality inspections and dispatches.
- FastAPI is stateless and computes planning/analytics from supplied input. It is not a second system of record.
- Redis supports cache/queue infrastructure; it is not authoritative business storage.

## Key journey
Procurement creates a PO -> warehouse records receipt -> receipt posts inventory movements -> planner creates work order -> reservation checks stock -> production consumes materials -> batch is created -> quality decides release/hold/fail -> dispatch is prepared for released batch.
