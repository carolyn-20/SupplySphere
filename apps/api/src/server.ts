import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import swaggerUi from "swagger-ui-express";
import { z } from "zod";
import { prisma } from "./db";
import { authenticate, allowRoles, signToken, verifyPassword } from "./auth";

const app = express();
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({ origin: process.env.WEB_ORIGIN?.split(",") || true }));
app.use(express.json({ limit: "2mb" }));
app.use(rateLimit({ windowMs: 60_000, limit: 300 }));
app.get("/api/health", (_req, res) => res.json({ status: "ok", service: "supplysphere-api" }));

app.post("/api/auth/login", async (req, res) => {
  const parsed = z.object({ email: z.string().email(), password: z.string().min(8) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Valid email and password are required" });
  const user = await prisma.user.findUnique({ where: { email: parsed.data.email.toLowerCase() } });
  if (!user || !user.active || !(await verifyPassword(parsed.data.password, user.passwordHash)))
    return res.status(401).json({ error: "Incorrect email or password" });
  const token = signToken({ id: user.id, email: user.email, role: user.role });
  res.json({ token, user: { id: user.id, name: user.name, email: user.email, role: user.role } });
});

app.use("/api", authenticate);

const resourceMap: Record<string, any> = {
  suppliers: prisma.supplier, warehouses: prisma.warehouse, items: prisma.item,
  purchaseOrders: prisma.purchaseOrder, goodsReceipts: prisma.goodsReceipt,
  inventory: prisma.stockMovement, boms: prisma.billOfMaterial, workOrders: prisma.workOrder,
  productionBatches: prisma.productionBatch, qualityInspections: prisma.qualityInspection,
  dispatches: prisma.dispatch, users: prisma.user
};
const includeMap: Record<string, any> = {
  purchaseOrders: { supplier: true, lines: { include: { item: true } } },
  goodsReceipts: { purchaseOrder: true },
  inventory: { item: true, bin: { include: { warehouse: true } } },
  boms: { lines: { include: { item: true } } },
  workOrders: { reservations: true, batches: true },
  productionBatches: { quality: true, workOrder: true },
  qualityInspections: { batch: true },
  warehouses: { bins: true }
};
const createSchemas: Record<string, any> = {
  suppliers: z.object({ code:z.string().min(1), name:z.string().min(1), email:z.string().email().optional().or(z.literal("")), phone:z.string().optional(), address:z.string().optional(), leadTimeDays:z.coerce.number().int().nonnegative().optional() }),
  warehouses: z.object({ code:z.string().min(1), name:z.string().min(1), location:z.string().optional() }),
  items: z.object({ sku:z.string().min(1), name:z.string().min(1), description:z.string().optional(), unit:z.string().optional(), reorderPoint:z.coerce.number().nonnegative().optional() }),
  dispatches: z.object({ number:z.string().min(1), batchNumber:z.string().min(1), destination:z.string().min(1), quantity:z.coerce.number().positive(), carrier:z.string().optional() }),
  qualityInspections: z.object({ batchId:z.string().min(1), inspector:z.string().optional(), status:z.enum(["PENDING","PASSED","FAILED","ON_HOLD"]).optional(), notes:z.string().optional() })
};

app.get("/api/dashboard", async (_req, res) => {
  const [suppliers, items, orders, workOrders, batches, dispatches, movements] = await Promise.all([
    prisma.supplier.count(), prisma.item.count(), prisma.purchaseOrder.count(),
    prisma.workOrder.count(), prisma.productionBatch.count(), prisma.dispatch.count(),
    prisma.stockMovement.findMany({ include: { item: true }, orderBy: { createdAt: "desc" }, take: 8 })
  ]);
  const lowStock = await Promise.all((await prisma.item.findMany()).map(async item => {
    const agg = await prisma.stockMovement.aggregate({ where: { itemId: item.id }, _sum: { quantity: true } });
    return { ...item, stock: agg._sum.quantity || 0 };
  }));
  res.json({ metrics: { suppliers, items, purchaseOrders: orders, workOrders, batches, dispatches, lowStock: lowStock.filter(i => i.stock <= i.reorderPoint).length }, lowStock: lowStock.filter(i => i.stock <= i.reorderPoint), recentMovements: movements });
});

for (const [path, model] of Object.entries(resourceMap)) {
  app.get(`/api/${path}`, async (req, res) => {
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 50)));
    const q = String(req.query.q || "");
    const where = path === "suppliers" ? { name: { contains: q, mode: "insensitive" } } :
      path === "items" ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { sku: { contains: q, mode: "insensitive" } }] } : {};
    const [data, total] = await Promise.all([
      model.findMany({ where, include: includeMap[path], orderBy: { createdAt: "desc" }, skip: (page - 1) * limit, take: limit }).catch(() => model.findMany({ skip: (page - 1) * limit, take: limit })),
      model.count({ where }).catch(() => 0)
    ]);
    res.json({ data, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  });
  app.post(`/api/${path}`, async (req, res) => {
    if (path === "users" && req.user?.role !== "ADMIN") return res.status(403).json({ error: "Admin only" });
    const schema = createSchemas[path];
    const body = schema ? schema.safeParse(req.body) : { success: true, data: req.body };
    if (!body.success) return res.status(400).json({ error: "Validation failed", details: body.error.flatten() });
    try {
      const record = await model.create({ data: body.data, include: includeMap[path] });
      res.status(201).json(record);
    } catch (e: any) { res.status(400).json({ error: e.code === "P2002" ? "A record with this unique value already exists" : "Unable to create record", details: e.message }); }
  });
  app.get(`/api/${path}/:id`, async (req, res) => {
    const record = await model.findUnique({ where: { id: req.params.id }, include: includeMap[path] });
    if (!record) return res.status(404).json({ error: "Record not found" });
    res.json(record);
  });
  app.patch(`/api/${path}/:id`, async (req, res) => {
    if (path === "users" && req.user?.role !== "ADMIN") return res.status(403).json({ error: "Admin only" });
    try { res.json(await model.update({ where: { id: req.params.id }, data: req.body, include: includeMap[path] })); }
    catch (e: any) { res.status(400).json({ error: "Unable to update record", details: e.message }); }
  });
  app.delete(`/api/${path}/:id`, async (req, res) => {
    if (req.user?.role !== "ADMIN") return res.status(403).json({ error: "Admin only" });
    try { await model.delete({ where: { id: req.params.id } }); res.status(204).send(); }
    catch (e: any) { res.status(400).json({ error: "Unable to delete record", details: e.message }); }
  });
}

// Create a purchase order with its line items.
app.post("/api/purchase-order-workflow", allowRoles("PROCUREMENT"), async (req, res) => {
  const schema = z.object({ number:z.string(), supplierId:z.string(), lines:z.array(z.object({ itemId:z.string(), quantity:z.number().positive(), unitPrice:z.number().nonnegative() })).min(1) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid purchase order", details: parsed.error.flatten() });
  try {
    const order = await prisma.purchaseOrder.create({ data: { number: parsed.data.number, supplierId: parsed.data.supplierId, status: "SUBMITTED", lines: { create: parsed.data.lines } }, include: { lines: true, supplier: true } });
    res.status(201).json(order);
  } catch (e: any) { res.status(400).json({ error: "Could not create purchase order", details: e.message }); }
});

// Receipt posts positive inventory ledger entries in one transaction.
app.post("/api/goods-receipt-workflow", allowRoles("WAREHOUSE","PROCUREMENT"), async (req, res) => {
  const schema = z.object({ number:z.string(), purchaseOrderId:z.string(), lines:z.array(z.object({ itemId:z.string(), quantity:z.number().positive(), binId:z.string().optional() })).min(1) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid receipt", details: parsed.error.flatten() });
  try {
    const result = await prisma.$transaction(async tx => {
      const receipt = await tx.goodsReceipt.create({ data: { number: parsed.data.number, purchaseOrderId: parsed.data.purchaseOrderId } });
      await tx.stockMovement.createMany({ data: parsed.data.lines.map(l => ({ itemId:l.itemId, quantity:l.quantity, binId:l.binId, receiptId:receipt.id, movementType:"RECEIPT", reference:receipt.number })) });
      return receipt;
    });
    res.status(201).json(result);
  } catch (e: any) { res.status(400).json({ error: "Receipt failed; no partial inventory update was committed", details: e.message }); }
});

// Reservation is transactional and checks stock minus active reservations.
app.post("/api/work-orders/:id/reserve", allowRoles("PLANNER"), async (req, res) => {
  try {
    const result = await prisma.$transaction(async tx => {
      const wo = await tx.workOrder.findUnique({ where: { id:req.params.id } });
      if (!wo || wo.status !== "DRAFT") throw new Error("Work order must exist and be DRAFT");
      const bom = await tx.billOfMaterial.findUnique({ where: { id:wo.bomId }, include: { lines:true } });
      if (!bom) throw new Error("BOM not found");
      for (const line of bom.lines) {
        const movement = await tx.stockMovement.aggregate({ where:{ itemId:line.itemId }, _sum:{ quantity:true } });
        const held = await tx.materialReservation.aggregate({ where:{ itemId:line.itemId, status:"RESERVED" }, _sum:{ quantity:true } });
        const required = line.quantity * wo.plannedQty;
        const available = (movement._sum.quantity || 0) - (held._sum.quantity || 0);
        if (available < required) throw new Error(`Insufficient stock for item ${line.itemId}. Required ${required}; available ${available}`);
        await tx.materialReservation.create({ data:{ workOrderId:wo.id, itemId:line.itemId, quantity:required } });
      }
      return tx.workOrder.update({ where:{ id:wo.id }, data:{ status:"RESERVED" }, include:{ reservations:true } });
    });
    res.json(result);
  } catch (e:any) { res.status(409).json({ error:e.message }); }
});
app.post("/api/work-orders/:id/release", allowRoles("PLANNER"), async (req,res) => {
  const wo = await prisma.workOrder.findUnique({ where:{ id:req.params.id } });
  if (!wo || wo.status !== "RESERVED") return res.status(409).json({ error:"Work order must be RESERVED" });
  res.json(await prisma.workOrder.update({ where:{ id:wo.id }, data:{ status:"RELEASED" } }));
});
app.post("/api/work-orders/:id/consume", allowRoles("PLANNER","WAREHOUSE"), async (req,res) => {
  const schema = z.object({ itemId:z.string(), quantity:z.number().positive() });
  const p = schema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error:"Invalid consumption" });
  try {
    const out = await prisma.$transaction(async tx => {
      const wo = await tx.workOrder.findUnique({ where:{ id:req.params.id } });
      if (!wo || !["RELEASED","IN_PROGRESS"].includes(wo.status)) throw new Error("Work order is not released");
      await tx.stockMovement.create({ data:{ itemId:p.data.itemId, quantity:-p.data.quantity, movementType:"PRODUCTION_CONSUMPTION", workOrderId:wo.id } });
      return tx.workOrder.update({ where:{ id:wo.id }, data:{ status:"IN_PROGRESS" } });
    });
    res.json(out);
  } catch(e:any) { res.status(409).json({ error:e.message }); }
});
app.post("/api/work-orders/:id/output", allowRoles("PLANNER"), async (req,res) => {
  const p = z.object({ number:z.string(), quantity:z.number().positive() }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error:"Invalid production output" });
  try {
    const batch = await prisma.productionBatch.create({ data:{ number:p.data.number, workOrderId:req.params.id, quantity:p.data.quantity } });
    await prisma.workOrder.update({ where:{ id:req.params.id }, data:{ producedQty:{ increment:p.data.quantity } } });
    res.status(201).json(batch);
  } catch(e:any) { res.status(400).json({ error:"Could not record production output", details:e.message }); }
});
app.post("/api/quality/:id/decision", allowRoles("QUALITY"), async (req,res) => {
  const p = z.object({ status:z.enum(["PASSED","FAILED","ON_HOLD"]), notes:z.string().optional(), inspector:z.string().optional() }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error:"Invalid quality decision" });
  const inspection = await prisma.qualityInspection.update({ where:{ id:req.params.id }, data:p.data, include:{ batch:true } });
  await prisma.productionBatch.update({ where:{ id:inspection.batchId }, data:{ status:p.data.status === "PASSED" ? "RELEASED" : p.data.status } });
  res.json(inspection);
});

app.get("/api/reports/inventory", async (_req,res) => {
  const items = await prisma.item.findMany();
  const report = await Promise.all(items.map(async item => {
    const sum = await prisma.stockMovement.aggregate({ where:{ itemId:item.id }, _sum:{ quantity:true } });
    return { sku:item.sku, name:item.name, unit:item.unit, onHand:sum._sum.quantity || 0, reorderPoint:item.reorderPoint };
  }));
  res.json(report);
});
app.get("/api/integrations/supplier/status", (_req,res) => res.json({ mode:"sandbox", connected:true, message:"Mock supplier adapter ready" }));
app.post("/api/integrations/shipping/quote", (req,res) => res.json({ mode:"sandbox", carrier:req.body.carrier || "DEMO CARRIER", estimatedDays:3, quoteReference:`Q-${Date.now()}` }));

app.get("/api-docs/openapi.json", (_req,res) => res.json({
  openapi:"3.0.3", info:{ title:"SupplySphere API", version:"1.0.0" },
  servers:[{ url:"http://localhost:4000/api" }],
  paths:{ "/health":{ get:{ summary:"Health check", responses:{ "200":{ description:"Healthy" } } } },
    "/auth/login":{ post:{ summary:"Login", responses:{ "200":{ description:"JWT and user" } } } },
    "/dashboard":{ get:{ security:[{bearerAuth:[]}], summary:"Dashboard metrics", responses:{ "200":{description:"Metrics"} } } },
    "/suppliers":{ get:{security:[{bearerAuth:[]}],summary:"List suppliers",responses:{"200":{description:"Supplier list"}}}, post:{security:[{bearerAuth:[]}],summary:"Create supplier",responses:{"201":{description:"Created"}}} },
    "/items":{ get:{security:[{bearerAuth:[]}],summary:"List items",responses:{"200":{description:"Item list"}}} },
    "/work-orders/{id}/reserve":{ post:{security:[{bearerAuth:[]}],summary:"Reserve BOM materials",responses:{"200":{description:"Reserved"},"409":{description:"Insufficient stock"}}} }
  },
  components:{ securitySchemes:{ bearerAuth:{ type:"http",scheme:"bearer",bearerFormat:"JWT" } } }
}));
app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(undefined, { swaggerUrl:"/api-docs/openapi.json" }));
app.use((err:any,_req:any,res:any,_next:any) => { console.error(err); res.status(500).json({ error:"Internal server error" }); });

const port = Number(process.env.API_PORT || 4000);
app.listen(port, () => console.log(`SupplySphere API listening on ${port}`));
