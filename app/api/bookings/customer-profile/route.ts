import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "../../../../lib/auth";
import { connectToDatabase } from "../../../../lib/mongodb";
import ServiceBookingModel from "../../../../models/ServiceBooking";

export const runtime = "nodejs";

export async function GET() {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session) {
      return NextResponse.json({ error: "Not logged in." }, { status: 401 });
    }

    await connectToDatabase();
    const latestBooking = await ServiceBookingModel.findOne({
      email: session.user.email.toLowerCase(),
    })
      .sort({ createdAt: -1 })
      .select("customerName phone email address pincode")
      .lean();

    return NextResponse.json({
      profile: {
        customerName: latestBooking?.customerName ?? session.user.name,
        phone: latestBooking?.phone ?? "",
        email: session.user.email,
        address: latestBooking?.address ?? "",
        pincode: latestBooking?.pincode ?? "",
      },
    });
  } catch (error) {
    console.error("Failed to load customer booking profile:", error);
    return NextResponse.json(
      { error: "Unable to load saved booking information." },
      { status: 500 },
    );
  }
}
