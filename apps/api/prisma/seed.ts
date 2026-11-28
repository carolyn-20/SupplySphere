import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
const prisma = new PrismaClient();
async function main() {
  const passwordHash = await bcrypt.hash(process.env.DEMO_ADMIN_PASSWORD || "SupplySphere123!", 12);
  await prisma.user.upsert({ where:{ email:"admin@suplysphere.local" }, update:{}, create:{ name:"System Administrator", email:"admin@suplysphere.local", passwordHash, role:"ADMIN" } });
  const supplier = await prisma.supplier.upsert({ where:{ code:"SUP-001" }, update:{}, create:{ code:"SUP-001", name:"Northstar Raw Materials", email:"orders@northstar.example", leadTimeDays:5, rating:4.7 } });
  const warehouse = await prisma.warehouse.upsert({ where:{ code:"WH-MAIN" }, update:{}, create:{ code:"WH-MAIN", name:"Main Warehouse", location:"Plant A" } });
  const bin = await prisma.bin.upsert({ where:{ warehouseId_code:{ warehouseId:warehouse.id, code:"A-01" } }, update:{}, create:{ warehouseId:warehouse.id, code:"A-01" } });
  const steel = await prisma.item.upsert({ where:{ sku:"MAT-STEEL" }, update:{}, create:{ sku:"MAT-STEEL", name:"Steel Sheet", unit:"kg", reorderPoint:50 } });
  const wood = await prisma.item.upsert({ where:{ sku:"MAT-WOOD" }, update:{}, create:{ sku:"MAT-WOOD", name:"Hardwood", unit:"kg", reorderPoint:30 } });
  await prisma.stockMovement.createMany({ data:[
    { itemId:steel.id, binId:bin.id, quantity:500, movementType:"OPENING_BALANCE", reference:"SEED" },
    { itemId:wood.id, binId:bin.id, quantity:250, movementType:"OPENING_BALANCE", reference:"SEED" }
  ], skipDuplicates:true });
  const bom = await prisma.billOfMaterial.upsert({ where:{ code:"BOM-CHAIR-V1" }, update:{}, create:{ code:"BOM-CHAIR-V1", productSku:"FG-CHAIR", productName:"Industrial Chair", lines:{ create:[{ itemId:steel.id, quantity:2 },{ itemId:wood.id, quantity:1 }] } } });
  const po = await prisma.purchaseOrder.upsert({ where:{ number:"PO-1001" }, update:{}, create:{ number:"PO-1001", supplierId:supplier.id, status:"APPROVED", lines:{ create:[{ itemId:steel.id, quantity:100, unitPrice:2.5 }] } } });
  console.log("Seeded demo records", { supplier:supplier.id, warehouse:warehouse.id, bom:bom.id, purchaseOrder:po.id });
}
main().finally(()=>prisma.$disconnect());
