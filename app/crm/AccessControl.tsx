"use client";

import { useCallback, useEffect, useState } from "react";
import { LoaderCircle, Save, ShieldCheck } from "lucide-react";
import type { CrmRole } from "./roles";

type AccessMember = {
  id: string;
  name: string;
  email?: string;
  permissions: string[];
};

type PermissionOption = { key: string; label: string };

export default function AccessControl({ role }: { role: CrmRole }) {
  const [members, setMembers] = useState<AccessMember[]>([]);
  const [options, setOptions] = useState<PermissionOption[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string[]>>({});
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadAccess = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/crm/access-control");
      const result: {
        members?: AccessMember[];
        permissionOptions?: PermissionOption[];
        error?: string;
      } = await response.json();
      if (!response.ok || !result.members || !result.permissionOptions) {
        throw new Error(result.error ?? "Unable to load access settings.");
      }
      setMembers(result.members);
      setOptions(result.permissionOptions);
      setDrafts(Object.fromEntries(result.members.map((member) => [member.id, member.permissions])));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Unable to load access settings.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAccess();
  }, [loadAccess]);

  function togglePermission(memberId: string, permission: string) {
    setDrafts((current) => {
      const assigned = current[memberId] ?? [];
      return {
        ...current,
        [memberId]: assigned.includes(permission)
          ? assigned.filter((item) => item !== permission)
          : [...assigned, permission],
      };
    });
    setNotice("");
  }

  async function savePermissions(member: AccessMember) {
    setSavingId(member.id);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/crm/access-control", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memberId: member.id, permissions: drafts[member.id] ?? [] }),
      });
      const result: { member?: AccessMember; error?: string } = await response.json();
      const savedMember = result.member;
      if (!response.ok || !savedMember) {
        throw new Error(result.error ?? "Unable to save access settings.");
      }
      setMembers((current) => current.map((item) => item.id === member.id ? savedMember : item));
      setDrafts((current) => ({ ...current, [member.id]: savedMember.permissions }));
      setNotice(`Access saved for ${member.name}.`);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Unable to save access settings.");
    } finally {
      setSavingId("");
    }
  }

  const title = role === "admin" ? "Manager access" : "Technician access";
  const description = role === "admin"
    ? "Choose which CRM sections each manager can access. Managers can only delegate technician access within the sections you enable."
    : "Choose which CRM sections each technician on your team can access.";

  return (
    <section className="space-y-6">
      <header>
        <p className="text-sm font-semibold text-emerald-700">Permissions</p>
        <h2 className="mt-1 text-2xl font-black tracking-tight sm:text-3xl">{title}</h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">{description}</p>
      </header>
      {error && <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm font-semibold text-red-700">{error}</p>}
      {notice && <p role="status" className="rounded-xl bg-emerald-50 p-4 text-sm font-semibold text-emerald-800">{notice}</p>}
      {loading ? (
        <p className="flex items-center gap-2 text-sm text-slate-600"><LoaderCircle className="animate-spin" size={17} />Loading access settings...</p>
      ) : members.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <ShieldCheck className="mx-auto text-slate-400" size={30} />
          <p className="mt-3 font-bold">{role === "admin" ? "No managers found." : "No technicians are assigned to your team."}</p>
        </div>
      ) : (
        <div className="grid gap-5 xl:grid-cols-2">
          {members.map((member) => {
            const assigned = drafts[member.id] ?? [];
            const unchanged = assigned.length === member.permissions.length &&
              assigned.every((permission) => member.permissions.includes(permission));
            return (
              <article key={member.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-black">{member.name}</h3>
                    {member.email && <p className="mt-1 text-sm text-slate-500">{member.email}</p>}
                  </div>
                  <button
                    type="button"
                    onClick={() => void savePermissions(member)}
                    disabled={savingId === member.id || unchanged}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {savingId === member.id ? <LoaderCircle className="animate-spin" size={16} /> : <Save size={16} />}
                    Save
                  </button>
                </div>
                <div className="mt-5 grid gap-2 sm:grid-cols-2">
                  {options.map((option) => (
                    <label key={option.key} className="flex cursor-pointer items-center gap-3 rounded-xl border border-slate-100 px-3 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50">
                      <input
                        type="checkbox"
                        checked={assigned.includes(option.key)}
                        onChange={() => togglePermission(member.id, option.key)}
                        className="size-4 accent-emerald-700"
                      />
                      <span>{option.label}</span>
                    </label>
                  ))}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
