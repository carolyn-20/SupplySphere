from fastapi.testclient import TestClient
from app.main import app
client = TestClient(app)

def test_mrp_shortage():
    response = client.post("/mrp/calculate", json={
        "product":"Chair","planned_quantity":10,
        "materials":[{"sku":"STEEL","quantity_per_unit":2,"available":5,"on_order":0}]
    })
    assert response.status_code == 200
    assert response.json()["materials"][0]["net_requirement"] == 15

def test_yield_rejects_impossible_good_units():
    response = client.post("/analytics/production-yield", json={"good_units":11,"total_units":10})
    assert response.status_code == 422
