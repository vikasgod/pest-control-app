import { useEffect, useState } from "react";
import { Mail, MapPin, RefreshCw, ShieldCheck, Tags, UserRound, UsersRound } from "lucide-react";

type Profile = {
  id?: string;
  name: string;
  email?: string;
  role: string;
  team?: string;
  location?: string;
  pincode?: string;
  status?: string;
  manager?: string;
  services?: string[];
};

export default function OurProfile() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  async function loadProfile() {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/technicians/profile");
      const result: { profile?: Profile; error?: string } = await response.json();
      if (!response.ok || !result.profile) {
        throw new Error(result.error ?? "Unable to load your profile.");
      }
      setProfile(result.profile);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Unable to load your profile.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadProfile();
  }, []);

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-emerald-700">My account</p>
          <h2 className="mt-1 text-2xl font-black tracking-tight sm:text-3xl">Profile</h2>
          <p className="mt-1 text-sm text-slate-500">Your account and assigned field-operation details.</p>
        </div>
        <button onClick={() => void loadProfile()} disabled={loading} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 disabled:opacity-50">
          <RefreshCw size={16} className={loading ? "animate-spin" : ""} /> Refresh
        </button>
      </header>

      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}

      {loading ? (
        <p className="rounded-2xl border bg-white p-10 text-center text-sm text-slate-500">Loading profile...</p>
      ) : profile ? (
        <div className="grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
          <aside className="rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-sm">
            <div className="mx-auto grid h-24 w-24 place-items-center rounded-full bg-emerald-100 text-3xl font-black text-emerald-800">
              {profile.name.split(" ").map((part) => part[0]).slice(0, 2).join("").toUpperCase()}
            </div>
            <h3 className="mt-4 text-xl font-black">{profile.name}</h3>
            <p className="mt-1 text-sm text-slate-500">{profile.email}</p>
            <span className="mt-4 inline-flex rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold capitalize text-emerald-700">{profile.role}</span>
          </aside>

          <div className="grid content-start gap-4 sm:grid-cols-2">
            {[
              { label: "Employee ID", value: profile.id ?? "Not assigned", icon: ShieldCheck },
              { label: "Team", value: profile.team ?? "Not assigned", icon: UsersRound },
              { label: "Location", value: profile.location ?? "Not assigned", icon: MapPin },
              { label: "Pincode", value: profile.pincode ?? "Not assigned", icon: MapPin },
              { label: "Manager", value: profile.manager ?? "Not assigned", icon: UserRound },
              { label: "Status", value: profile.status ?? "Active", icon: ShieldCheck },
            ].map(({ label, value, icon: Icon }) => (
              <article key={label} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-center gap-3 text-slate-500"><Icon size={17} /><span className="text-xs font-bold uppercase tracking-wider">{label}</span></div>
                <p className="mt-3 font-black text-[#102a33]">{value}</p>
              </article>
            ))}
            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:col-span-2">
              <div className="flex items-center gap-3 text-slate-500"><Tags size={17} /><span className="text-xs font-bold uppercase tracking-wider">Service specialties</span></div>
              <div className="mt-3 flex flex-wrap gap-2">
                {profile.services?.length ? profile.services.map((service) => (
                  <span key={service} className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">{service}</span>
                )) : <span className="text-sm text-slate-500">No specialties assigned</span>}
              </div>
            </article>
            {profile.email && (
              <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:col-span-2">
                <div className="flex items-center gap-3"><Mail size={17} className="text-emerald-700" /><span className="text-sm font-semibold">{profile.email}</span></div>
              </article>
            )}
          </div>
        </div>
      ) : null}
    </section>
  );
}