import { connectToDatabase } from "./mongodb";
import TechnicianModel from "../models/Technician";

export const managerPermissionOptions = [
  { key: "dashboard", label: "Dashboard" },
  { key: "leads", label: "Leads" },
  { key: "customers", label: "Customers" },
  { key: "staff", label: "Staff" },
  { key: "bookings", label: "Bookings" },
  { key: "followUps", label: "Follow-ups" },
  { key: "reports", label: "Reports" },
  { key: "technicianAccess", label: "Technician access" },
] as const;

export const technicianPermissionOptions = [
  { key: "dashboard", label: "Dashboard" },
  { key: "assignedLeads", label: "Assigned leads" },
  { key: "serviceVisits", label: "Service visits" },
  { key: "serviceReport", label: "Service report" },
  { key: "profile", label: "Profile" },
] as const;

export type ManagerPermission = (typeof managerPermissionOptions)[number]["key"];
export type TechnicianPermission = (typeof technicianPermissionOptions)[number]["key"];
export type CrmPermission = ManagerPermission | TechnicianPermission | "services" | "blog" | "accessControl";
export type CrmUserRole = "admin" | "manager" | "technician";

export type CrmUserIdentity = {
  id: string;
  name: string;
  email: string;
};

const managerKeys = managerPermissionOptions.map(({ key }) => key);
const technicianKeys = technicianPermissionOptions.map(({ key }) => key);

function validPermissions(value: unknown, allowed: readonly string[], fallback: readonly string[]) {
  if (!Array.isArray(value)) return [...fallback];
  return [...new Set(value.filter((permission): permission is string =>
    typeof permission === "string" && allowed.includes(permission),
  ))];
}

export function normalizePermissions(value: unknown, role: "manager" | "technician") {
  return role === "manager"
    ? validPermissions(value, managerKeys, managerKeys)
    : validPermissions(value, technicianKeys, technicianKeys);
}

export async function getEffectiveCrmPermissions(
  role: CrmUserRole,
  user: CrmUserIdentity,
): Promise<string[]> {
  if (role === "admin") {
    return [...managerKeys, ...technicianKeys, "services", "blog", "accessControl"];
  }

  await connectToDatabase();
  const staffRole = role === "manager" ? "Manager" : "Technician";
  const staff = await TechnicianModel.findOne({
    role: staffRole,
    isDeleted: { $ne: true },
    $or: [
      { userId: user.id },
      { email: user.email.trim().toLowerCase() },
      { name: user.name },
    ],
  }).select("crmPermissions manager").lean();

  const permissions = normalizePermissions(staff?.crmPermissions, role);
  if (role !== "technician" || !staff?.manager) return permissions;

  const manager = await TechnicianModel.findOne({
    role: "Manager",
    name: staff.manager,
    isDeleted: { $ne: true },
  }).select("crmPermissions").lean();
  if (!manager) return [];

  const managerPermissions = normalizePermissions(manager.crmPermissions, "manager");
  const managerKeyByTechnicianPermission: Record<TechnicianPermission, ManagerPermission> = {
    dashboard: "dashboard",
    assignedLeads: "leads",
    serviceVisits: "bookings",
    serviceReport: "reports",
    profile: "technicianAccess",
  };
  return permissions.filter((permission): permission is TechnicianPermission =>
    (technicianKeys as readonly string[]).includes(permission) &&
    managerPermissions.includes(managerKeyByTechnicianPermission[permission as TechnicianPermission]),
  );
}

export async function hasCrmPermission(
  role: CrmUserRole,
  user: CrmUserIdentity,
  permission: CrmPermission,
) {
  if (role === "admin") return true;
  return (await getEffectiveCrmPermissions(role, user)).includes(permission);
}
