"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Clock3, Mail, Phone, RefreshCw, Search } from "lucide-react";

type LeadStatus = "New" | "Assigned" | "Quoted" | "Accepted" | "Declined";

type Lead = {
  id: string;
  customerName: string;
  phone: string;
  email: string;
  location: string;
  service: string;
  status: LeadStatus;
  assignedTechnicianName?: string;
  quoteAmount?: number;
  quotedAt?: string;
  createdAt: string;
};

export default function FollowUps() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadLeads = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/follow-ups");
      const result: { leads?: Lead[]; error?: string } = await response.json();
      if (!response.ok || !result.leads) {
        throw new Error(result.error ?? "Unable to load follow-ups.");
      }
      setLeads(result.leads);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Unable to load follow-ups.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLeads();
  }, [loadLeads]);

  const followUps = useMemo(() => {
    const term = query.trim().toLowerCase();
    return leads.filter((lead) => {
      if (!["New", "Assigned", "Quoted", "Declined"].includes(lead.status)) return false;
      if (!term) return true;
      return `${lead.customerName} ${lead.phone} ${lead.email} ${lead.service} ${lead.location} ${lead.assignedTechnicianName ?? ""}`
        .toLowerCase()
        .includes(term);
    }).sort((left, right) => {
      const leftDate = new Date(left.quotedAt ?? left.createdAt).getTime();
      const rightDate = new Date(right.quotedAt ?? right.createdAt).getTime();
      return rightDate - leftDate;
    });
  }, [leads, query]);

  const statusTone: Record<LeadStatus, string> = {
    New: "bg-sky-50 text-sky-700",
    Assigned: "bg-amber-50 text-amber-700",
    Quoted: "bg-violet-50 text-violet-700",
    Accepted: "bg-emerald-50 text-emerald-700",
    Declined: "bg-rose-50 text-rose-700",
  };

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-emerald-700">Lead follow-up</p>
          <h2 className="mt-1 text-2xl font-black tracking-tight sm:text-3xl">Follow-ups</h2>
          <p className="mt-1 text-sm text-slate-500">Pending leads that need assignment or customer follow-up.</p>
        </div>
        <button onClick={() => void loadLeads()} disabled={loading} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 disabled:opacity-50">
          <RefreshCw size={16} className={loading ? "animate-spin" : ""} /> Refresh
        </button>
      </header>

      <div className="grid gap-4 sm:grid-cols-3">
        {[
          ["New leads", leads.filter((lead) => lead.status === "New").length],
          ["Assigned leads", leads.filter((lead) => lead.status === "Assigned").length],
          ["Awaiting response", leads.filter((lead) => lead.status === "Quoted").length],
        ].map(([label, count]) => (
          <article key={label} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">{label}</p>
            <p className="mt-2 text-3xl font-black">{count}</p>
          </article>
        ))}
      </div>

      <label className="flex max-w-md items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-slate-400">
        <Search size={17} />
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search follow-ups" className="min-w-0 flex-1 text-sm text-slate-800 outline-none" />
      </label>

      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}

      {loading ? (
        <p className="rounded-2xl border bg-white p-10 text-center text-sm text-slate-500">Loading follow-ups...</p>
      ) : followUps.length === 0 ? (
        <div className="rounded-2xl border bg-white p-10 text-center">
          <Clock3 className="mx-auto text-slate-400" />
          <p className="mt-3 font-bold">No follow-ups pending</p>
          <p className="mt-1 text-sm text-slate-500">New or assigned leads will appear here.</p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="divide-y divide-slate-100">
            {followUps.map((lead) => (
              <article key={lead.id} className="flex flex-col gap-4 p-5 md:flex-row md:items-center md:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-black">{lead.customerName}</h3>
                    <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${statusTone[lead.status]}`}>{lead.status}</span>
                  </div>
                  <p className="mt-1 text-sm text-slate-600">{lead.service} · {lead.location}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    Technician: {lead.assignedTechnicianName ?? "Not assigned"}
                    {lead.quoteAmount !== undefined ? ` · Quote ₹${lead.quoteAmount.toLocaleString("en-IN")}` : ""}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <a href={`tel:${lead.phone}`} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-bold text-slate-700"><Phone size={14} /> Call</a>
                  <a href={`mailto:${lead.email}`} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-bold text-slate-700"><Mail size={14} /> Email</a>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
