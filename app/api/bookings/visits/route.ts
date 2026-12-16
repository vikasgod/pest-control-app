import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "../../../../lib/auth";
import { hasCrmPermission } from "../../../../lib/crm-permissions";
import { connectToDatabase } from "../../../../lib/mongodb";
import { defaultVisitsPerYear } from "../../../../lib/service-types";
import ServiceBookingModel from "../../../../models/ServiceBooking";
import TechnicianModel from "../../../../models/Technician";

export const runtime = "nodejs";

function errorResponse(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

export async function POST(request: Request) {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    const role = session?.user.role;
    if (!session || (role !== "admin" && role !== "manager" && role !== "technician")) {
      return errorResponse("CRM authorization required.", 403);
    }
    const permission = role === "technician" ? "serviceVisits" : "bookings";
    if (!await hasCrmPermission(role, session.user, permission)) {
      return errorResponse("Visit completion access is not enabled for your account.", 403);
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return errorResponse("Invalid JSON request body.", 400);
    }
    if (typeof body !== "object" || body === null || typeof (body as Record<string, unknown>).id !== "string") {
      return errorResponse("A booking ID is required.", 400);
    }
    const id = (body as { id: string }).id;

    await connectToDatabase();
    const booking = await ServiceBookingModel.findOne({ id }).lean();
    if (!booking) return errorResponse("Booking not found.", 404);
    if (booking.status === "Cancelled") return errorResponse("Cancelled bookings cannot have completed visits.", 409);

    if (role === "manager") {
      const technician = await TechnicianModel.findOne({
        id: booking.technicianId,
        role: "Technician",
        manager: session.user.name,
      }).select("id").lean();
      if (!technician) return errorResponse("You do not have access to this booking.", 403);
    } else if (role === "technician") {
      const technician = await TechnicianModel.findOne({
        id: booking.technicianId,
        role: "Technician",
        isDeleted: { $ne: true },
        $or: [
          { userId: session.user.id },
          { email: session.user.email.trim().toLowerCase() },
          { name: session.user.name },
        ],
      }).select("id").lean();
      if (!technician) return errorResponse("This booking is not assigned to you.", 403);
    }

    const visitsPerYear = booking.visitsPerYear ?? defaultVisitsPerYear(booking.serviceType ?? "One time");
    const updatedBooking = await ServiceBookingModel.findOneAndUpdate(
      {
        id,
        status: { $ne: "Cancelled" },
        $or: [
          { completedVisits: { $lt: visitsPerYear } },
          { completedVisits: { $exists: false } },
          { completedVisits: null },
        ],
      },
      {
        $inc: { completedVisits: 1 },
        $push: {
          visitHistory: {
            completedAt: new Date(),
            completedBy: session.user.name,
            completedByUserId: session.user.id,
          },
        },
      },
      { new: true, runValidators: true },
    ).lean();

    if (!updatedBooking) {
      return errorResponse("All included visits have already been completed.", 409);
    }

    const completedVisits = updatedBooking.completedVisits ?? 0;
    return NextResponse.json({
      booking: {
        id: updatedBooking.id,
        completedVisits,
        remainingVisits: Math.max(0, visitsPerYear - completedVisits),
        visitHistory: (updatedBooking.visitHistory ?? []).map((visit: { completedAt: Date; completedBy: string }) => ({
          completedAt: visit.completedAt,
          completedBy: visit.completedBy,
        })),
      },
    });
  } catch (error) {
    console.error("Failed to record completed service visit:", error);
    return errorResponse("Unable to record the completed visit.", 500);
  }
}
