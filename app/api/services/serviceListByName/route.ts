import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "../../../../lib/mongodb";
import ServiceCategoryModel, { type StoredServiceCategory } from "../../../../models/ServiceCategory";
import { defaultVisitsPerYear } from "../../../../lib/service-types";

export async function GET(req: NextRequest) {
    try {
        const title = req.nextUrl.searchParams.get("name");
        if (!title) {
            return NextResponse.json(
                { success: false, message: "Service name is required" },
                { status: 400 }
            );
        }
        let serviceName = title.split("-").map((item: any) => item[0].toUpperCase() + item.slice(1)).join(" ");
        await connectToDatabase();
        const category = await ServiceCategoryModel.findOne({ name: serviceName }).lean();
        if (!category) return NextResponse.json({ services: [] }, { status: 200 });
        return NextResponse.json({
            id: category.id,
            name: category.name,
            services: category.services.map((service: StoredServiceCategory["services"][number]) => ({
                ...service,
                serviceType: service.serviceType ?? "One time",
                visitsPerYear: service.visitsPerYear ?? defaultVisitsPerYear(service.serviceType ?? "One time"),
            })),
        }, { status: 200 })

    } catch (error) {
        return NextResponse.json({ message: `get Service List error ${error}` }, { status: 500 })
    }
}