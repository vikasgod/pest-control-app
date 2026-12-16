
import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "../../../../lib/mongodb";
import ServiceCategoryModel, { type StoredServiceCategory } from "../../../../models/ServiceCategory";
import { defaultVisitsPerYear } from "../../../../lib/service-types";

export async function GET(req: NextRequest) {
  try {
    await connectToDatabase();

    const { searchParams } = new URL(req.url);
    const q = searchParams.get("q")?.trim();
    if (!q) {
      return NextResponse.json(
        { success: false, message: "Search query is required" },
        { status: 400 }
      );
    }

    const serviceCategories = await ServiceCategoryModel.find({
      $or: [
        { name: { $regex: q, $options: "i" } },
        { "services.name": { $regex: q, $options: "i" } },
      ],
    }).limit(10).lean();
    return NextResponse.json({
      success: true,
      count: serviceCategories.length,
      data: serviceCategories.map((category) => ({
        id: category.id,
        name: category.name,
        services: category.services.map((service: StoredServiceCategory["services"][number]) => ({
          id: service.id,
          name: service.name,
          serviceType: service.serviceType ?? "One time",
          visitsPerYear: service.visitsPerYear ?? defaultVisitsPerYear(service.serviceType ?? "One time"),
          propertyType: service.propertyType ?? "1 BHK",
          areaTypes: service.areaTypes ?? [],
          durationMinutes: service.durationMinutes,
          price: service.price,
          discountPrice: service.discountPrice,
          isActive: service.isActive,
        })),
      })),
    });
  } catch (error) {
    console.error("Search API error:", error);

    return NextResponse.json(
      { success: false, message: "Something went wrong" },
      { status: 500 }
    );
  }
}
