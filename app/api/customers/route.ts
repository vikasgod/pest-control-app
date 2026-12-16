import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "../../../lib/auth";
import { hasCrmPermission } from "../../../lib/crm-permissions";
import { connectToDatabase } from "../../../lib/mongodb";
import { defaultVisitsPerYear } from "../../../lib/service-types";
import ServiceBookingModel from "../../../models/ServiceBooking";
import TechnicianModel from "../../../models/Technician";

export const runtime = "nodejs";

export async function GET() {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    const role = session?.user.role;
    if (!session || (role !== "admin" && role !== "manager")) {
      return NextResponse.json({ error: "Admin or manager authorization required." }, { status: 403 });
    }
    if (!await hasCrmPermission(role, session.user, "customers")) {
      return NextResponse.json({ error: "Customer access is not enabled for your account." }, { status: 403 });
    }

    await connectToDatabase();
    const technicianIds = role === "manager"
      ? await TechnicianModel.find({
          role: "Technician",
          manager: session.user.name,
          isDeleted: { $ne: true },
        }).distinct("id")
      : [];
    const bookings = await ServiceBookingModel.find(
      role === "admin" ? {} : { technicianId: { $in: technicianIds } },
    ).sort({ createdAt: -1 }).lean();

    return NextResponse.json({
      bookings: bookings.map(({ _id, __v, ...booking }) => ({
        ...booking,
        serviceType: booking.serviceType ?? "One time",
        visitsPerYear: booking.visitsPerYear ?? defaultVisitsPerYear(booking.serviceType ?? "One time"),
        completedVisits: booking.completedVisits ?? 0,
        remainingVisits: booking.status === "Cancelled"
          ? 0
          : Math.max(
              0,
              (booking.visitsPerYear ?? defaultVisitsPerYear(booking.serviceType ?? "One time")) -
                (booking.completedVisits ?? 0),
            ),
      })),
    });
  } catch (error) {
    console.error("Failed to load customer records:", error);
    return NextResponse.json({ error: "Unable to load customer records." }, { status: 500 });
  }
}
