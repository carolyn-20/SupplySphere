# Database ER diagram

```mermaid
erDiagram
  SUPPLIER ||--o{ PURCHASE_ORDER : supplies
  PURCHASE_ORDER ||--o{ PURCHASE_ORDER_LINE : contains
  ITEM ||--o{ PURCHASE_ORDER_LINE : ordered
  WAREHOUSE ||--o{ BIN : contains
  BIN ||--o{ STOCK_MOVEMENT : location
  ITEM ||--o{ STOCK_MOVEMENT : ledger
  PURCHASE_ORDER ||--o{ GOODS_RECEIPT : received_as
  GOODS_RECEIPT ||--o{ STOCK_MOVEMENT : posts
  BILL_OF_MATERIAL ||--o{ BOM_LINE : defines
  ITEM ||--o{ BOM_LINE : component
  WORK_ORDER ||--o{ MATERIAL_RESERVATION : reserves
  WORK_ORDER ||--o{ PRODUCTION_BATCH : produces
  PRODUCTION_BATCH ||--o{ QUALITY_INSPECTION : inspected_by
```
