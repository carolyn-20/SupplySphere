from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field
from typing import List
from collections import defaultdict

app = FastAPI(title="SupplySphere Planning & Analytics", version="1.0.0")

class MaterialLine(BaseModel):
    sku: str
    quantity_per_unit: float = Field(gt=0)
    available: float = Field(ge=0)
    on_order: float = Field(default=0, ge=0)
    reorder_point: float = Field(default=0, ge=0)

class MRPRequest(BaseModel):
    product: str
    planned_quantity: float = Field(gt=0)
    materials: List[MaterialLine]

@app.get("/health")
def health():
    return {"status": "ok", "service": "planning"}

@app.post("/mrp/calculate")
def calculate_mrp(payload: MRPRequest):
    results = []
    for material in payload.materials:
        gross = material.quantity_per_unit * payload.planned_quantity
        net = max(0, gross - material.available - material.on_order)
        results.append({
            "sku": material.sku,
            "gross_requirement": round(gross, 4),
            "available": material.available,
            "on_order": material.on_order,
            "net_requirement": round(net, 4),
            "shortage": net > 0,
            "reorder_alert": material.available <= material.reorder_point
        })
    return {"product": payload.product, "planned_quantity": payload.planned_quantity, "materials": results,
            "has_shortage": any(x["shortage"] for x in results)}

class SupplierKPI(BaseModel):
    supplier: str
    on_time_deliveries: int = Field(ge=0)
    total_deliveries: int = Field(gt=0)
    rejected_quantity: float = Field(default=0, ge=0)
    received_quantity: float = Field(gt=0)

@app.post("/analytics/supplier-performance")
def supplier_performance(rows: List[SupplierKPI]):
    return [{"supplier": r.supplier,
             "on_time_rate": round(r.on_time_deliveries / r.total_deliveries * 100, 2),
             "rejection_rate": round(r.rejected_quantity / r.received_quantity * 100, 2)}
            for r in rows]

class YieldInput(BaseModel):
    good_units: int = Field(ge=0)
    total_units: int = Field(gt=0)
    downtime_minutes: int = Field(default=0, ge=0)

@app.post("/analytics/production-yield")
def production_yield(payload: YieldInput):
    if payload.good_units > payload.total_units:
        raise HTTPException(status_code=422, detail="Good units cannot exceed total units")
    return {"yield_percent": round(payload.good_units / payload.total_units * 100, 2),
            "defective_units": payload.total_units - payload.good_units,
            "downtime_minutes": payload.downtime_minutes}

class AgingLine(BaseModel):
    sku: str
    quantity: float = Field(ge=0)
    age_days: int = Field(ge=0)

@app.post("/analytics/inventory-aging")
def inventory_aging(rows: List[AgingLine]):
    buckets = {"0-30": 0.0, "31-60": 0.0, "61-90": 0.0, "90+": 0.0}
    for row in rows:
        key = "0-30" if row.age_days <= 30 else "31-60" if row.age_days <= 60 else "61-90" if row.age_days <= 90 else "90+"
        buckets[key] += row.quantity
    return {"buckets": buckets, "total_quantity": sum(buckets.values())}
