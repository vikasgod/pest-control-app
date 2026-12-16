import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "../../../../lib/auth";
import { defaultVisitsPerYear } from "../../../../lib/service-types";
import { connectToDatabase } from "../../../../lib/mongodb";
import ServiceBookingModel from "../../../../models/ServiceBooking";

export const runtime = "nodejs";

export async function GET() {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session) {
      return NextResponse.json({ error: "Please sign in to view your bookings." }, { status: 401 });
    }
    if (session.user.role !== "customer") {
      return NextResponse.json({ error: "Customer account required." }, { status: 403 });
    }

    await connectToDatabase();
    const bookings = await ServiceBookingModel.find({
      email: session.user.email.trim().toLowerCase(),
    })
      .select("id categoryName serviceName serviceType visitsPerYear completedVisits visitHistory price technicianName requestedService pincode date timeSlot status createdAt")
      .sort({ createdAt: -1 })
      .lean();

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
        visitHistory: (booking.visitHistory ?? []).map((visit: { completedAt: Date; completedBy: string }) => ({
          completedAt: visit.completedAt,
          completedBy: visit.completedBy,
        })),
      })),
    });
  } catch (error) {
    console.error("Failed to load customer bookings:", error);
    return NextResponse.json({ error: "Unable to load your bookings." }, { status: 500 });
  }
}
