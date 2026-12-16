import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "../../../lib/auth";
import { hasCrmPermission } from "../../../lib/crm-permissions";
import { connectToDatabase } from "../../../lib/mongodb";
import LeadModel from "../../../models/Lead";
import TechnicianModel from "../../../models/Technician";

export const runtime = "nodejs";

export async function GET() {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    const role = session?.user.role;
    if (!session || (role !== "admin" && role !== "manager")) {
      return NextResponse.json({ error: "Admin or manager authorization required." }, { status: 403 });
    }
    if (role === "manager" && !await hasCrmPermission(role, session.user, "followUps")) {
      return NextResponse.json({ error: "Follow-up access is not enabled for your account." }, { status: 403 });
    }

    await connectToDatabase();
    const query: Record<string, unknown> = {
      status: { $in: ["New", "Assigned", "Quoted", "Declined"] },
    };
    if (role === "manager") {
      const teamTechnicianIds = await TechnicianModel.find({
        role: "Technician",
        manager: session.user.name,
        isDeleted: { $ne: true },
      }).distinct("id");
      query.$or = [
        { status: "New" },
        { managerName: session.user.name },
        { assignedTechnicianId: { $in: teamTechnicianIds } },
      ];
    }

    const leads = await LeadModel.find(query)
      .select("id customerName phone email location service status assignedTechnicianName quoteAmount quotedAt createdAt")
      .sort({ createdAt: -1 })
      .lean();
    return NextResponse.json({
      leads: leads.map(({ _id, __v, ...lead }) => lead),
    });
  } catch (error) {
    console.error("Failed to load CRM follow-ups:", error);
    return NextResponse.json({ error: "Unable to load follow-ups." }, { status: 500 });
  }
}
