"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { LayoutDashboard, Truck, ShoppingCart, PackageCheck, Boxes, Warehouse, ClipboardList, Factory, ShieldCheck, BarChart3, Settings, LogOut, Plus, RefreshCw, Search, Menu, X } from "lucide-react";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api";
const modules:Record<string,{title:string,endpoint:string,fields:string[],description:string}> = {
  dashboard:{title:"Overview",endpoint:"dashboard",fields:[],description:"Live view of procurement, inventory and production operations."},
  suppliers:{title:"Suppliers",endpoint:"suppliers",fields:["code","name","email","phone","address","leadTimeDays"],description:"Manage supplier profiles, contacts and lead times."},
  items:{title:"Items & Materials",endpoint:"items",fields:["sku","name","description","unit","reorderPoint"],description:"Maintain raw materials, finished goods and stock thresholds."},
  warehouses:{title:"Warehouses",endpoint:"warehouses",fields:["code","name","location"],description:"Manage plants, warehouses and storage locations."},
  purchaseOrders:{title:"Purchase Orders",endpoint:"purchaseOrders",fields:["number","supplierId","status","notes"],description:"Create and track procurement orders."},
  goodsReceipts:{title:"Goods Receipts",endpoint:"goodsReceipts",fields:["number","purchaseOrderId","reference"],description:"Record incoming supplier deliveries."},
  inventory:{title:"Inventory Ledger",endpoint:"inventory",fields:["itemId","quantity","movementType","reference"],description:"Audit every stock movement with append-only ledger entries."},
  boms:{title:"Bills of Materials",endpoint:"boms",fields:["code","productSku","productName","version"],description:"Define material recipes for manufactured products."},
  workOrders:{title:"Work Orders",endpoint:"workOrders",fields:["number","bomId","plannedQty","dueAt","notes"],description:"Plan and release production work."},
  productionBatches:{title:"Production Batches",endpoint:"productionBatches",fields:["number","workOrderId","quantity","status"],description:"Track production output and batch traceability."},
  qualityInspections:{title:"Quality Inspections",endpoint:"qualityInspections",fields:["batchId","inspector","status","notes"],description:"Record inspection outcomes and holds."},
  dispatches:{title:"Dispatch",endpoint:"dispatches",fields:["number","batchNumber","destination","quantity","carrier"],description:"Prepare and track finished-goods shipments."},
  reports:{title:"Reports & Analytics",endpoint:"reports/inventory",fields:[],description:"Inventory availability, reorder alerts and operational insights."},
  users:{title:"Users & Access",endpoint:"users",fields:["name","email","passwordHash","role"],description:"Manage platform users and access roles. Admin only."}
};
const nav=[["dashboard","Overview",LayoutDashboard],["suppliers","Suppliers",Truck],["purchaseOrders","Purchase Orders",ShoppingCart],["goodsReceipts","Goods Receipts",PackageCheck],["inventory","Inventory",Boxes],["warehouses","Warehouses",Warehouse],["items","Items",PackageCheck],["boms","Bill of Materials",ClipboardList],["workOrders","Work Orders",Factory],["productionBatches","Production Batches",Boxes],["qualityInspections","Quality",ShieldCheck],["dispatches","Dispatch",Truck],["reports","Reports",BarChart3],["users","Users & Access",Settings]] as const;

function getToken(){if(typeof window==="undefined")return "";return localStorage.getItem("ss_token")||""}
function localRows(key:string){return JSON.parse(localStorage.getItem("ss_data_"+key)||"[]")}
function saveRows(key:string,rows:any[]){localStorage.setItem("ss_data_"+key,JSON.stringify(rows))}
async function api(path:string,options:RequestInit={}) {
 if(getToken()==="local-session"){
  const [endpoint,query]=path.split("?");const method=(options.method||"GET").toUpperCase();
  if(endpoint==="dashboard"){const keys=["suppliers","items","purchaseOrders","workOrders","productionBatches","dispatches"];const metrics:any={};keys.forEach(k=>metrics[k]=localRows(k).length);metrics.batches=metrics.productionBatches;metrics.lowStock=localRows("items").filter((x:any)=>Number(x.onHand||0)<=Number(x.reorderPoint||0)).length;return {metrics,recentMovements:localRows("inventory").slice(-8).reverse()}}
  if(endpoint==="reports/inventory"){return localRows("items").map((i:any)=>({...i,onHand:localRows("inventory").filter((m:any)=>m.itemId===i.id).reduce((s:number,m:any)=>s+Number(m.quantity||0),0)}))}
  const key=endpoint.split("/")[0];let rows=localRows(key);
  if(method==="GET"){const q=new URLSearchParams(query||"").get("q")||"";return {data:rows.filter((r:any)=>!q||JSON.stringify(r).toLowerCase().includes(q.toLowerCase()))}}
  if(method==="POST"){const body=JSON.parse(String(options.body||"{}"));const row={id:crypto.randomUUID(),...body,createdAt:new Date().toISOString()};rows.push(row);saveRows(key,rows);return row}
  if(method==="DELETE"){const id=endpoint.split("/")[1];rows=rows.filter((r:any)=>r.id!==id);saveRows(key,rows);return null}
  throw new Error("Unsupported action");
 }
 const token=getToken(); const res=await fetch(`${API}/${path}`,{...options,headers:{"Content-Type":"application/json",...(token?{Authorization:`Bearer ${token}`}:{ }),...(options.headers||{})},cache:"no-store"});
 if(res.status===401 && typeof window!=="undefined"){localStorage.removeItem("ss_token");}
 if(!res.ok){const body=await res.json().catch(()=>({}));throw new Error(body.error||`Request failed (${res.status})`)}
 return res.status===204?null:res.json();
}
export default function ModulePage(){
 const params=useParams();const router=useRouter();const moduleKey=String(params.module||"dashboard");
 const [tokenReady,setTokenReady]=useState(false),[data,setData]=useState<any[]>([]),[metrics,setMetrics]=useState<any>({}),[loading,setLoading]=useState(true),[error,setError]=useState(""),[query,setQuery]=useState(""),[showForm,setShowForm]=useState(false),[form,setForm]=useState<Record<string,string>>({}),[busy,setBusy]=useState(false),[toast,setToast]=useState("");
 const config=modules[moduleKey]||modules.dashboard;
 useEffect(()=>{if(!getToken())router.replace("/login");else setTokenReady(true)},[router]);
 async function load(){setLoading(true);setError("");try{
   if(moduleKey==="dashboard"){const d=await api("dashboard");setMetrics(d.metrics);setData(d.recentMovements||[])}
   else if(moduleKey==="reports"){setData(await api("reports/inventory"))}
   else {const d=await api(`${config.endpoint}?q=${encodeURIComponent(query)}`);setData(d.data||[])}
 }catch(e:any){setError(e.message)}finally{setLoading(false)}}
 useEffect(()=>{if(tokenReady)load()},[tokenReady,moduleKey]);
 const filtered=useMemo(()=>data.filter(x=>JSON.stringify(x).toLowerCase().includes(query.toLowerCase())),[data,query]);
 async function create(e:React.FormEvent){e.preventDefault();setBusy(true);setError("");try{
   const payload={...form};
   for(const k of ["leadTimeDays","reorderPoint","quantity","plannedQty","version"])if(payload[k])payload[k]=Number(payload[k]) as any;
   if(moduleKey==="users"){payload.passwordHash=payload.passwordHash||"ChangeMe123!"}
   await api(config.endpoint,{method:"POST",body:JSON.stringify(payload)});
   setShowForm(false);setForm({});setToast("Record created successfully");load();
 }catch(e:any){setError(e.message)}finally{setBusy(false)}}
 async function remove(id:string){if(!confirm("Delete this record? This action cannot be undone."))return;try{await api(`${config.endpoint}/${id}`,{method:"DELETE"});setToast("Record deleted");load()}catch(e:any){setError(e.message)}}
 function logout(){localStorage.removeItem("ss_token");router.replace("/login")}
 if(!tokenReady)return <div className="p-10">Loading SupplySphere…</div>;
 return <div className="min-h-screen">
  <aside className="sidebar">
   <div className="brand px-3 pb-7"><div className="flex items-center gap-2 text-white font-bold text-xl"><span className="bg-blue-500 rounded-lg p-2">S</span> SupplySphere</div><div className="text-xs text-slate-400 mt-2">MANUFACTURING OS</div></div>
   <nav className="space-y-1">{nav.map(([key,label,Icon])=><Link key={key} href={`/${key}`} className={`navitem ${moduleKey===key?"active":""}`} title={label}><Icon size={18}/><span className="navtext">{label}</span></Link>)}</nav>
   <button onClick={logout} className="navitem mt-8 w-full"><LogOut size={18}/><span className="navtext">Sign out</span></button>
  </aside>
  <main className="main">
   <div className="flex items-center justify-between mb-7 gap-3"><div><div className="text-xs uppercase tracking-widest text-slate-400">Operations / {config.title}</div><h1 className="text-3xl font-bold mt-2">{config.title}</h1><p className="muted text-sm mt-1">{config.description}</p></div><div className="flex gap-2"><button className="btn secondary flex items-center gap-2" onClick={load}><RefreshCw size={16}/> Refresh</button>{config.fields.length>0&&<button className="btn flex items-center gap-2" onClick={()=>setShowForm(true)}><Plus size={16}/> Add new</button>}</div></div>
   {error&&<div className="card mb-4 border-red-200 text-red-700">{error}</div>}
   {toast&&<div className="card mb-4 border-green-200 text-green-700">{toast}<button className="float-right" onClick={()=>setToast("")}>×</button></div>}
   {moduleKey==="dashboard"?<>
    <div className="gridcards mb-5">{[["Suppliers",metrics.suppliers],["Items",metrics.items],["Purchase orders",metrics.purchaseOrders],["Work orders",metrics.workOrders],["Production batches",metrics.batches],["Dispatches",metrics.dispatches],["Low-stock items",metrics.lowStock]].map(([label,value])=><div className="card" key={String(label)}><div className="muted text-sm">{label}</div><div className="text-3xl font-bold mt-3">{value??"—"}</div><div className="text-xs text-slate-400 mt-2">Current database count</div></div>)}</div>
    <div className="contentgrid"><section className="card"><h2 className="font-bold text-lg mb-3">Recent inventory movements</h2><DataTable data={data} columns={["createdAt","movementType","item","quantity","reference"]}/></section><section className="card"><h2 className="font-bold text-lg mb-3">Quick actions</h2><div className="grid gap-2">{[["Create supplier","/suppliers"],["Create purchase order","/purchaseOrders"],["Record goods receipt","/goodsReceipts"],["Plan production","/workOrders"],["Review quality","/qualityInspections"]].map(([l,h])=><Link className="p-3 rounded-lg bg-slate-50 hover:bg-blue-50 text-sm font-semibold" href={h} key={h}>{l} →</Link>)}</div><p className="muted text-xs mt-4">Use the navigation to access every operational module.</p></section></div>
   </>:<section className="card">
     <div className="flex justify-between items-center gap-3 mb-4"><div className="relative w-full max-w-sm"><Search className="absolute left-3 top-3 text-slate-400" size={16}/><input className="field pl-9" placeholder="Search records…" value={query} onChange={e=>setQuery(e.target.value)}/></div><span className="muted text-sm">{filtered.length} records</span></div>
     {moduleKey==="reports"?<div className="gridcards mb-4">{filtered.map((r:any)=><div className="card" key={r.sku}><div className="font-bold">{r.name}</div><div className="muted text-xs">{r.sku}</div><div className="text-2xl font-bold mt-3">{r.onHand} <small className="text-sm">{r.unit}</small></div><div className={r.onHand<=r.reorderPoint?"text-red-600 text-xs mt-2":"text-green-700 text-xs mt-2"}>{r.onHand<=r.reorderPoint?"Below reorder point":"Stock healthy"} · reorder at {r.reorderPoint}</div></div>)}</div>:<DataTable data={filtered} columns={config.fields.length?["id",...config.fields,"createdAt"]:["id","createdAt"]} onDelete={remove}/>}
   </section>}
   {showForm&&<div className="fixed inset-0 bg-slate-950/50 z-50 flex items-center justify-center p-4"><div className="bg-white rounded-2xl p-6 w-full max-w-xl max-h-[90vh] overflow-auto"><div className="flex justify-between mb-5"><h2 className="text-xl font-bold">Create {config.title}</h2><button onClick={()=>setShowForm(false)}><X/></button></div><form onSubmit={create} className="grid grid-cols-2 gap-3">{config.fields.map(f=><label key={f} className="text-sm font-semibold">{f.replace(/([A-Z])/g," $1").replace(/^./,s=>s.toUpperCase())}<input required={!["email","phone","address","description","notes","leadTimeDays","reorderPoint","version","dueAt","passwordHash","status"].includes(f)} className="field mt-1" value={form[f]||""} onChange={e=>setForm({...form,[f]:e.target.value})} placeholder={f}/></label>)}<div className="col-span-2 flex justify-end gap-2 mt-3"><button type="button" className="btn secondary" onClick={()=>setShowForm(false)}>Cancel</button><button className="btn" disabled={busy}>{busy?"Saving…":"Save record"}</button></div></form><p className="muted text-xs mt-4">Related records must exist first. Use their IDs from the corresponding module.</p></div></div>}
  </main>
 </div>;
}
function DataTable({data,columns,onDelete}:{data:any[],columns:string[],onDelete?:(id:string)=>void}){
 if(!data.length)return <div className="text-center py-12 muted">No records found. Add a record or adjust your search.</div>;
 return <div className="overflow-x-auto"><table className="table"><thead><tr>{columns.map(c=><th key={c}>{c.replace(/([A-Z])/g," $1")}</th>)}{onDelete&&<th>Actions</th>}</tr></thead><tbody>{data.map((row:any,i)=><tr key={row.id||i}>{columns.map(c=><td key={c}>{typeof row[c]==="object"&&row[c]!==null?(row[c].name||row[c].sku||row[c].number||JSON.stringify(row[c]).slice(0,60)):String(row[c]??"—").slice(0,90)}</td>)}{onDelete&&<td><button className="text-red-600 text-xs font-semibold" onClick={()=>onDelete(row.id)}>Delete</button></td>}</tr>)}</tbody></table></div>;
}
