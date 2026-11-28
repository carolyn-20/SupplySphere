# Operations and incident runbook

## Stock mismatch
1. Capture the affected SKU, warehouse/bin, time window and request IDs.
2. Compare the append-only stock movement ledger with the physical count.
3. Check duplicate receipts, reversed adjustments and production consumption.
4. Correct using an approved, auditable adjustment movement; never edit historical ledger rows.
5. Add a regression test for the triggering path.

## Work order cannot reserve
1. Inspect BOM version and required quantity.
2. Calculate on-hand from stock movements.
3. Subtract active reservations.
4. Check whether another work order reserved the same stock.
5. Correct data or planning quantities and retry after review.

## Supplier delay
1. Mark expected delivery at risk.
2. Re-run MRP with revised on-order dates/quantities.
3. Review alternate supplier or production schedule.
4. Notify planning and procurement.

## Failed deployment
1. Stop rollout and retain logs.
2. Verify health/readiness endpoints.
3. Check migration status and database connectivity.
4. Roll back application image where safe; use forward-only migrations for schema changes.
5. Record incident timeline and regression coverage.

## Backup/restore
Use managed PostgreSQL backup in production. For local development, `pg_dump` and `pg_restore` can be used. Test restores into a separate database before relying on backups.
