import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "../../../../lib/auth";
import { hasCrmPermission } from "../../../../lib/crm-permissions";
import { connectToDatabase } from "../../../../lib/mongodb";
import { defaultVisitsPerYear } from "../../../../lib/service-types";
import ServiceBookingModel from "../../../../models/ServiceBooking";
import TechnicianModel from "../../../../models/Technician";

export const runtime = "nodejs";

export async function GET() {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session || session.user.role !== "technician") {
      return NextResponse.json({ error: "Technician authorization required." }, { status: 403 });
    }
    if (!await hasCrmPermission("technician", session.user, "serviceVisits")) {
      return NextResponse.json({ error: "Service visit access is not enabled for your account." }, { status: 403 });
    }

    await connectToDatabase();
    const technician = await TechnicianModel.findOne({
      role: "Technician",
      isDeleted: { $ne: true },
      $or: [
        { userId: session.user.id },
        { email: session.user.email.trim().toLowerCase() },
        { name: session.user.name },
      ],
    }).select("id").lean();
    if (!technician) {
      return NextResponse.json({ error: "Technician profile not found." }, { status: 404 });
    }

    const bookings = await ServiceBookingModel.find({ technicianId: technician.id })
      .select("id customerName phone address serviceName serviceType visitsPerYear completedVisits visitHistory price requestedService pincode date timeSlot status")
      .sort({ date: 1, timeSlot: 1 })
      .lean();

    return NextResponse.json({
      bookings: bookings.map(({ _id, __v, ...booking }) => {
        const visitsPerYear = booking.visitsPerYear ?? defaultVisitsPerYear(booking.serviceType ?? "One time");
        const completedVisits = booking.completedVisits ?? 0;
        return {
          ...booking,
          serviceType: booking.serviceType ?? "One time",
          visitsPerYear,
          completedVisits,
          remainingVisits: booking.status === "Cancelled" ? 0 : Math.max(0, visitsPerYear - completedVisits),
          visitHistory: (booking.visitHistory ?? []).map((visit: { completedAt: Date; completedBy: string }) => ({
            completedAt: visit.completedAt,
            completedBy: visit.completedBy,
          })),
        };
      }),
    });
  } catch (error) {
    console.error("Failed to load technician bookings:", error);
    return NextResponse.json({ error: "Unable to load assigned service visits." }, { status: 500 });
  }
}
