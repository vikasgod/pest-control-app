import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "../../../lib/auth";
import { getRoleAccess, getRolePermissions, type CrmRole } from "../../../lib/role-access";
import { getEffectiveCrmPermissions } from "../../../lib/crm-permissions";

export const runtime = "nodejs";

function normalizeRole(role: string | null | undefined): CrmRole {
  if (role === "admin" || role === "manager" || role === "technician" || role === "customer") {
    return role;
  }

  return "customer";
}

export async function GET() {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    const role = normalizeRole((session?.user as { role?: string } | undefined)?.role);
    if (!session) {
      return NextResponse.json({ error: "Authorization required." }, { status: 401 });
    }
    const access = getRoleAccess(role);
    const permissions = getRolePermissions(role);
    const crmPermissions = role === "admin" || role === "manager" || role === "technician"
      ? await getEffectiveCrmPermissions(role, session.user)
      : [];
    return NextResponse.json({
      role,
      roleLabel: role === "admin" ? "Admin" : role === "manager" ? "Manager" : role === "technician" ? "Technician" : "Customer",
      access,
      permissions,
      crmPermissions,
    });
  } catch (error) {
    console.error("Failed to read session for role access API:", error);
    return NextResponse.json({ error: "Unable to load role access." }, { status: 500 });
  }
}
