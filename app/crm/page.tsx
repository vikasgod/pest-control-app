"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  CalendarCheck,
  Clock3,
  LayoutDashboard,
  Settings,
  ShieldCheck,
  TrendingUp,
  UserRound,
  Users,
} from "lucide-react";
import { authClient } from "../../lib/auth-client";
import { type CrmRole, roleLabels } from "./roles";
import { CrmModuleRenderer } from "../../components/CrmModuleRenderer";

const adminNav = [
  ["Dashboard", LayoutDashboard],
  ["Leads", Users],
  ["Customers", UserRound],
  ["Staff", UserRound],
  ["Services", Settings],
  ["Bookings", CalendarCheck],
  ["Reports", TrendingUp],
  ["Blog", BookOpen],
  ["Access Control", ShieldCheck],
] as const;

const managerNav = [
  ["Dashboard", LayoutDashboard],
  ["Leads", Users],
  ["Customers", UserRound],
  ["Staff", UserRound],
  ["Bookings", CalendarCheck],
  ["Follow-ups", Clock3],
  ["Technician Access", ShieldCheck],
] as const;

const technicianNav = [
  ["Dashboard", LayoutDashboard],
  ["Assigned Leads", Users],
  ["Service Visits", CalendarCheck],
  ["Service Report", TrendingUp],
  ["Profile", Settings],
] as const;

const navPermission: Record<string, string> = {
  Dashboard: "dashboard",
  Leads: "leads",
  "Assigned Leads": "assignedLeads",
  Customers: "customers",
  Staff: "staff",
  Services: "services",
  Bookings: "bookings",
  "Service Visits": "serviceVisits",
  Reports: "reports",
  "Service Report": "serviceReport",
  Profile: "profile",
  "Follow-ups": "followUps",
  Blog: "blog",
  "Access Control": "accessControl",
  "Technician Access": "technicianAccess",
};

export default function CRM() {
  const router = useRouter();
  const [active, setActive] = useState("Dashboard");
  const [permissions, setPermissions] = useState<string[] | null>(null);
  const [accessError, setAccessError] = useState("");
  const { data: session, isPending } = authClient.useSession();
  const sessionRole = session
    ? (session.user as typeof session.user & { role?: string }).role
    : undefined;
  const role: CrmRole | null =
    sessionRole === "admin" || sessionRole === "manager" || sessionRole === "technician" || sessionRole === "customer"
      ? sessionRole
      : session
        ? "customer"
        : null;

  useEffect(() => {
    if (!role || role === "customer") return;
    setPermissions(null);
    setAccessError("");
    let activeRequest = true;
    fetch("/api/crm/access-control")
      .then(async (response) => {
        const result: { myPermissions?: string[]; error?: string } = await response.json();
        if (!response.ok || !result.myPermissions) {
          throw new Error(result.error ?? "Unable to load CRM permissions.");
        }
        if (activeRequest) setPermissions(result.myPermissions);
      })
      .catch((error: unknown) => {
        if (activeRequest) setAccessError(error instanceof Error ? error.message : "Unable to load CRM permissions.");
      });
    return () => {
      activeRequest = false;
    };
  }, [role]);

  const allNav = role === "admin" ? adminNav : role === "manager" ? managerNav : technicianNav;
  const visibleNav = permissions
    ? allNav.filter(([name]) => role === "admin" || permissions.includes(navPermission[name]))
    : [];

  useEffect(() => {
    if (!isPending && role === "customer") {
      router.replace("/");
    }
  }, [isPending, role, router]);

  useEffect(() => {
    if (visibleNav.length > 0 && !visibleNav.some(([name]) => name === active)) {
      setActive(visibleNav[0][0]);
    }
  }, [active, visibleNav]);

  if (isPending) {
    return <main className="grid min-h-screen place-items-center">Loading CRM...</main>;
  }

  if (!session || !role) {
    return (
      <main className="grid min-h-screen place-items-center bg-[#f5f8f7] p-6">
        <section className="max-w-md rounded-3xl border bg-white p-8 text-center shadow-sm">
          <h1 className="text-2xl font-black">Sign in to Pestquro CRM</h1>
          <p className="mt-2 text-slate-600">Log in to view your account and services.</p>
          <Link href="/login" className="mt-6 inline-flex rounded-xl bg-emerald-700 px-5 py-3 font-bold text-white">Sign in</Link>
        </section>
      </main>
    );
  }

  if (role === "customer") {
    return <main className="grid min-h-screen place-items-center">Returning to the customer website...</main>;
  }

  if (!permissions) {
    return (
      <main className="grid min-h-screen place-items-center p-6 text-center">
        <div>
          <p className="font-bold">{accessError || "Loading your CRM permissions..."}</p>
          {accessError && <button type="button" onClick={() => window.location.reload()} className="mt-4 font-bold text-emerald-700">Try again</button>}
        </div>
      </main>
    );
  }

  if (visibleNav.length === 0) {
    return <main className="grid min-h-screen place-items-center p-6 text-center">No CRM sections are enabled for your account. Contact your administrator.</main>;
  }

  return (
    <div className="min-h-screen bg-[#f5f8f7] text-[#102a33]">
      <aside className="fixed hidden h-screen w-64 border-r bg-[#072f29] p-5 text-white md:block">
        <Link href="/crm" className="text-2xl font-black">Pestquro<span className="text-emerald-300">.</span></Link>
        <p className="mt-1 text-xs text-white/50">Business CRM · {roleLabels[role]}</p>
        <nav className="mt-10 space-y-2">
          {visibleNav.map(([name, Icon]) => (
            <button
              key={name}
              onClick={() => setActive(name)}
              className={`flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-sm font-bold ${active === name ? "bg-white text-[#072f29]" : "text-white/70 hover:bg-white/10"}`}
            >
              <Icon size={18} />{name}
            </button>
          ))}
        </nav>
        <div className="absolute bottom-6 left-5 right-5 rounded-2xl bg-white/10 p-4">
          <p className="text-xs text-white/50">Logged in as</p>
          <b>{roleLabels[role]}</b>
          <p className="mt-1 text-xs text-emerald-300">
            {role === "admin" ? "Full access" : role === "manager" ? "Team oversight" : role === "technician" ? "Field operations" : "Customer access"}
          </p>
        </div>
      </aside>
      <main className="md:ml-64">
        <header className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-4 border-b bg-white/90 px-5 py-4 backdrop-blur md:px-8">
          <div>
            <h1 className="text-xl font-black">{active}</h1>
            <p className="text-xs text-slate-500">Manage your pest-control business</p>
          </div>
          <div className="flex w-full items-center justify-between gap-3 sm:w-auto sm:justify-start">

            <div className="flex items-center gap-3">
              <span className="hidden text-sm font-semibold sm:inline">{session.user.name} · {roleLabels[role]}</span>
              <button onClick={() => authClient.signOut().then(() => router.push("/login"))} className="whitespace-nowrap rounded-xl border px-3 py-2 text-sm font-bold">Sign out</button>
            </div>
          </div>
        </header>
        <nav aria-label="CRM sections" className="flex gap-2 overflow-x-auto border-b bg-white px-5 py-3 md:hidden">
          {visibleNav.map(([name, Icon]) => (
            <button
              key={name}
              onClick={() => setActive(name)}
              aria-current={active === name ? "page" : undefined}
              className={`flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-sm font-bold ${active === name ? "bg-emerald-100 text-emerald-900" : "text-slate-600 hover:bg-slate-100"}`}
            >
              <Icon size={16} />{name}
            </button>
          ))}
        </nav>
        <div className="p-4 sm:p-5 md:p-8">
          <CrmModuleRenderer active={active} role={role} managerName={session.user.name} permissions={permissions} />
        </div>
      </main>
    </div>
  );
}
