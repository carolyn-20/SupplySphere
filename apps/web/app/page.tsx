"use client";
import {useEffect,useState} from "react";
import {useRouter} from "next/navigation";
export default function Home(){const router=useRouter();const [user,setUser]=useState<any>(null);useEffect(()=>{try{const u=JSON.parse(localStorage.getItem("ss_user")||"null");const t=localStorage.getItem("ss_token");if(u&&t){setUser(u);router.replace("/dashboard")}else router.replace("/login")}catch{router.replace("/login")}},[router]);return <main className="min-h-screen flex items-center justify-center bg-slate-50"><div className="card p-8 text-center"><h1 className="text-xl font-bold">SupplySphere</h1><p className="muted">Checking your session…</p></div></main>}
