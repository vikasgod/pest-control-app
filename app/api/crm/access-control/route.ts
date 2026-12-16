import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "../../../../lib/auth";
import {
  getEffectiveCrmPermissions,
  managerPermissionOptions,
  normalizePermissions,
  technicianPermissionOptions,
} from "../../../../lib/crm-permissions";
import { connectToDatabase } from "../../../../lib/mongodb";
import TechnicianModel from "../../../../models/Technician";

export const runtime = "nodejs";

function errorResponse(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

function isPermissionList(value: unknown, allowed: readonly string[]): value is string[] {
  return Array.isArray(value) &&
    value.every((permission) => typeof permission === "string" && allowed.includes(permission));
}

async function getAccess() {
  const session = await auth.api.getSession({ headers: await headers() });
  const role = session?.user.role;
  if (!session || (role !== "admin" && role !== "manager")) return null;
  return { session, role };
}

export async function GET() {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    const role = session?.user.role;
    if (!session || (role !== "admin" && role !== "manager" && role !== "technician")) {
      return errorResponse("CRM authorization required.", 403);
    }

    await connectToDatabase();
    const myPermissions = await getEffectiveCrmPermissions(role, {
      id: session.user.id,
      name: session.user.name,
      email: session.user.email,
    });

    if (role === "admin") {
      const managers = await TechnicianModel.find({
        role: "Manager",
        isDeleted: { $ne: true },
      }).select("id name email crmPermissions").sort({ name: 1 }).lean();
      return NextResponse.json({
        myPermissions,
        members: managers.map((manager) => ({
          id: manager.id,
          name: manager.name,
          ...(manager.email ? { email: manager.email } : {}),
          permissions: normalizePermissions(manager.crmPermissions, "manager"),
        })),
        permissionOptions: managerPermissionOptions,
      });
    }

    if (role === "technician") {
      return NextResponse.json({ myPermissions, members: [], permissionOptions: [] });
    }

    const technicians = await TechnicianModel.find({
      role: "Technician",
      manager: session.user.name,
      isDeleted: { $ne: true },
    }).select("id name email crmPermissions").sort({ name: 1 }).lean();
    return NextResponse.json({
      myPermissions,
      members: myPermissions.includes("technicianAccess")
        ? technicians.map((technician) => ({
            id: technician.id,
            name: technician.name,
            ...(technician.email ? { email: technician.email } : {}),
            permissions: normalizePermissions(technician.crmPermissions, "technician"),
          }))
        : [],
      permissionOptions: technicianPermissionOptions,
    });
  } catch (error) {
    console.error("Failed to load CRM access settings:", error);
    return errorResponse("Unable to load CRM access settings.", 500);
  }
}

export async function PUT(request: Request) {
  try {
    const access = await getAccess();
    if (!access) return errorResponse("Admin or manager authorization required.", 403);

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return errorResponse("Invalid JSON request body.", 400);
    }
    if (typeof body !== "object" || body === null) {
      return errorResponse("Access settings are required.", 400);
    }
    const payload = body as Record<string, unknown>;
    const { memberId, permissions } = payload;
    if (typeof memberId !== "string" || !memberId.trim() || !Array.isArray(permissions)) {
      return errorResponse("A staff member and permission list are required.", 400);
    }

    const targetRole = access.role === "admin" ? "Manager" : "Technician";
    const options = access.role === "admin" ? managerPermissionOptions : technicianPermissionOptions;
    const allowed = options.map(({ key }) => key);
    if (!isPermissionList(permissions, allowed)) {
      return errorResponse("One or more permissions are invalid for this staff role.", 400);
    }

    await connectToDatabase();
    if (access.role === "manager") {
      const managerPermissions = await getEffectiveCrmPermissions("manager", {
        id: access.session.user.id,
        name: access.session.user.name,
        email: access.session.user.email,
      });
      if (!managerPermissions.includes("technicianAccess")) {
        return errorResponse("You do not have permission to manage technician access.", 403);
      }
      const requiredManagerPermission: Record<string, string> = {
        dashboard: "dashboard",
        assignedLeads: "leads",
        serviceVisits: "bookings",
        serviceReport: "reports",
        profile: "technicianAccess",
      };
      if (permissions.some((permission) =>
        !managerPermissions.includes(requiredManagerPermission[permission]),
      )) {
        return errorResponse("You cannot grant a technician access that you do not have.", 403);
      }
    }

    const targetFilter: Record<string, unknown> = {
      id: memberId,
      role: targetRole,
      isDeleted: { $ne: true },
    };
    if (access.role === "manager") targetFilter.manager = access.session.user.name;
    const updated = await TechnicianModel.findOneAndUpdate(
      targetFilter,
      { $set: { crmPermissions: normalizePermissions(permissions, targetRole === "Manager" ? "manager" : "technician") } },
      { new: true, runValidators: true },
    ).select("id name crmPermissions").lean();
    if (!updated) return errorResponse("That staff member is not available for your team.", 404);

    return NextResponse.json({
      member: {
        id: updated.id,
        name: updated.name,
        permissions: normalizePermissions(updated.crmPermissions, targetRole === "Manager" ? "manager" : "technician"),
      },
    });
  } catch (error) {
    console.error("Failed to save CRM access settings:", error);
    return errorResponse("Unable to save CRM access settings.", 500);
  }
}
