import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "../../../lib/auth";
import { getCrmDummyData } from "../../../lib/crm-dummy-data";

export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() });
  const role = session?.user.role;
  if (
    role !== "admin" &&
    role !== "manager" &&
    role !== "technician"
  ) {
    return NextResponse.json({ error: "CRM authorization required." }, { status: 403 });
  }

  const payload = getCrmDummyData(role);

  return NextResponse.json({
    role,
    generatedAt: new Date().toISOString(),
    data: payload,
  });
}
