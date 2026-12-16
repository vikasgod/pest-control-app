"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { CalendarDays, Clock3, MapPin, RefreshCw, ShieldCheck } from "lucide-react";

type Booking = {
  id: string;
  categoryName: string;
  serviceName: string;
  serviceType: string;
  visitsPerYear: number;
  completedVisits: number;
  remainingVisits: number;
  visitHistory: Array<{ completedAt: string; completedBy: string }>;
  price: number;
  technicianName: string;
  requestedService: string;
  pincode: string;
  date: string;
  timeSlot: string;
  status: "Pending" | "Confirmed" | "Cancelled";
};

function formatDate(value: string) {
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export default function MyBookings() {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [needsLogin, setNeedsLogin] = useState(false);

  const loadBookings = useCallback(async () => {
    setLoading(true);
    setError("");
    setNeedsLogin(false);
    try {
      const response = await fetch("/api/bookings/mine");
      const result: { bookings?: Booking[]; error?: string } = await response.json();
      if (response.status === 401) {
        setNeedsLogin(true);
        return;
      }
      if (!response.ok || !result.bookings) {
        throw new Error(result.error ?? "Unable to load your bookings.");
      }
      setBookings(result.bookings);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Unable to load your bookings.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBookings();
  }, [loadBookings]);

  return (
    <main className="min-h-[60vh] bg-[#f5f8f7] px-4 py-10 text-[#102a33] sm:px-6">
      <section className="mx-auto max-w-5xl space-y-6">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-emerald-700">Customer account</p>
            <h1 className="mt-1 text-3xl font-black">My bookings</h1>
            <p className="mt-1 text-sm text-slate-500">Your booked services, visit plan and appointment details.</p>
          </div>
          <button onClick={() => void loadBookings()} disabled={loading} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 disabled:opacity-50">
            <RefreshCw size={16} className={loading ? "animate-spin" : ""} /> Refresh
          </button>
        </header>

        {error && <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm font-semibold text-red-700">{error}</p>}

        {loading ? (
          <p role="status" className="rounded-2xl border bg-white p-10 text-center text-sm text-slate-500">Loading your bookings...</p>
        ) : needsLogin ? (
          <div className="rounded-2xl border bg-white p-10 text-center">
            <p className="font-bold">Sign in to see bookings linked to your account.</p>
            <Link href={`/login?callbackUrl=${encodeURIComponent("/my-bookings")}`} className="mt-4 inline-flex rounded-xl bg-emerald-700 px-5 py-3 font-bold text-white">Log in</Link>
          </div>
        ) : bookings.length === 0 ? (
          <div className="rounded-2xl border bg-white p-10 text-center">
            <CalendarDays className="mx-auto text-slate-400" />
            <p className="mt-3 font-bold">No bookings yet</p>
            <p className="mt-1 text-sm text-slate-500">Once you book a service while signed in, it will appear here.</p>
            <Link href="/search" className="mt-4 inline-flex rounded-xl bg-emerald-700 px-5 py-3 font-bold text-white">Find a service</Link>
          </div>
        ) : (
          <div className="space-y-4">
            {bookings.map((booking) => (
              <article key={booking.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-slate-400">Booking {booking.id}</p>
                    <h2 className="mt-1 text-xl font-black">{booking.serviceName}</h2>
                    <p className="mt-1 text-sm text-slate-500">{booking.categoryName} · {booking.requestedService}</p>
                  </div>
                  <span className={`rounded-full px-3 py-1 text-xs font-bold ${booking.status === "Confirmed" ? "bg-emerald-100 text-emerald-700" : booking.status === "Cancelled" ? "bg-rose-100 text-rose-700" : "bg-amber-100 text-amber-700"}`}>{booking.status}</span>
                </div>
                <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <Detail icon={ShieldCheck} label="Service plan" value={`${booking.serviceType} · ${booking.visitsPerYear} ${booking.visitsPerYear === 1 ? "visit" : "visits"} per year`} />
                  <Detail icon={ShieldCheck} label="Visit progress" value={`${booking.completedVisits} completed · ${booking.remainingVisits} remaining`} />
                  <Detail icon={CalendarDays} label="Appointment" value={formatDate(booking.date)} />
                  <Detail icon={Clock3} label="Time" value={booking.timeSlot} />
                  <Detail icon={MapPin} label="Service location" value={`${booking.pincode} · ${booking.technicianName}`} />
                </div>
                {booking.visitHistory.length > 0 && (
                  <div className="mt-4 rounded-xl bg-emerald-50 p-4">
                    <h3 className="text-sm font-bold text-emerald-900">Completed visits</h3>
                    <ul className="mt-2 space-y-1">
                      {booking.visitHistory.map((visit, index) => (
                        <li key={`${visit.completedAt}-${index}`} className="text-sm text-slate-700">
                          Visit {index + 1} · {new Date(visit.completedAt).toLocaleString("en-IN")} · {visit.completedBy}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                <p className="mt-4 border-t border-slate-100 pt-4 text-sm font-bold">Service price: ₹{booking.price.toLocaleString("en-IN")}</p>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}

function Detail({ icon: Icon, label, value }: { icon: typeof CalendarDays; label: string; value: string }) {
  return (
    <div className="rounded-xl bg-slate-50 p-3">
      <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-400"><Icon size={14} />{label}</p>
      <p className="mt-2 text-sm font-semibold text-slate-700">{value}</p>
    </div>
  );
}
