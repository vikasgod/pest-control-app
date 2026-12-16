import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "../../../../lib/auth";
import { connectToDatabase } from "../../../../lib/mongodb";
import TechnicianModel from "../../../../models/Technician";

export const runtime = "nodejs";

export async function GET() {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session) {
      return NextResponse.json({ error: "Authorization required." }, { status: 401 });
    }

    await connectToDatabase();
    const staff = await TechnicianModel.findOne({
      isDeleted: { $ne: true },
      $or: [
        { userId: session.user.id },
        { email: session.user.email },
        { name: session.user.name },
      ],
    }).lean();

    if (!staff) {
      return NextResponse.json({
        profile: {
          name: session.user.name,
          email: session.user.email,
          role: session.user.role ?? "technician",
        },
      });
    }

    const { _id, __v, userId, isDeleted, ...profile } = staff;
    return NextResponse.json({
      profile: {
        ...profile,
        email: profile.email ?? session.user.email,
        role: session.user.role ?? "technician",
      },
    });
  } catch (error) {
    console.error("Failed to load CRM profile:", error);
    return NextResponse.json(
      { error: "Unable to load your profile." },
      { status: 500 },
    );
  }
}
