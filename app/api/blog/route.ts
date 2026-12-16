import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { blogPosts } from "../../blog/posts";
import { connectToDatabase } from "../../../lib/mongodb";
import BlogPostModel from "../../../models/BlogPost";

export const runtime = "nodejs";

const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const allowedImageTypes = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

function errorResponse(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

type BlogSectionInput = { heading: string; paragraphs: string[]; tips?: string[] };

function isBlogSectionInput(section: unknown): section is BlogSectionInput {
  if (typeof section !== "object" || section === null || !("heading" in section) || !("paragraphs" in section)) {
    return false;
  }
  return (
    typeof section.heading === "string" &&
    section.heading.trim().length > 0 &&
    section.heading.length <= 160 &&
    Array.isArray(section.paragraphs) &&
    section.paragraphs.length > 0 &&
    section.paragraphs.every((paragraph: unknown) =>
      typeof paragraph === "string" && paragraph.trim().length > 0,
    ) &&
    (!("tips" in section) ||
      (Array.isArray(section.tips) &&
        section.tips.every((tip: unknown) => typeof tip === "string" && tip.trim().length > 0)))
  );
}

export async function GET(request: Request) {
  try {
    await connectToDatabase();
    await BlogPostModel.bulkWrite(
      blogPosts.map((post) => ({
        updateOne: {
          filter: { slug: post.slug },
          update: { $setOnInsert: { ...post, isSeeded: true, isDeleted: false } },
          upsert: true,
        },
      })),
    );
    const slug = new URL(request.url).searchParams.get("slug");
    const posts = await BlogPostModel.find(slug ? { slug, isDeleted: { $ne: true } } : { isDeleted: { $ne: true } })
      .sort({ createdAt: -1 })
      .lean();

    return NextResponse.json({
      posts: posts.map(({ _id, __v, createdAt, updatedAt, isSeeded, isDeleted, ...post }) => post),
    });
  } catch (error) {
    console.error("Failed to load blog posts from MongoDB:", error);
    return errorResponse("Unable to load blog posts.", 500);
  }
}

export async function PATCH(request: Request) {
  const { auth } = await import("../../../lib/auth");
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session || session.user.role !== "admin") {
    return errorResponse("Admin authorization required.", 403);
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return errorResponse("Invalid form submission.", 400);
  }

  const originalSlug = form.get("originalSlug");
  const title = form.get("title");
  const category = form.get("category");
  const excerpt = form.get("excerpt");
  const heading = form.get("heading");
  const content = form.get("content");
  const sectionsInput = form.get("sections");
  const image = form.get("image");
  if (
    typeof originalSlug !== "string" ||
    typeof title !== "string" ||
    typeof category !== "string" ||
    typeof excerpt !== "string" ||
    typeof heading !== "string" ||
    typeof content !== "string" ||
    (sectionsInput !== null && typeof sectionsInput !== "string") ||
    (image !== null && !(image instanceof File))
  ) {
    return errorResponse("Complete all blog fields and check the cover image.", 400);
  }
  if (!originalSlug.trim() || !title.trim() || !category.trim() || !heading.trim() || !content.trim()) {
    return errorResponse("Blog fields cannot be empty.", 400);
  }
  if (title.trim().length > 150 || category.trim().length > 80 || heading.trim().length > 160 || excerpt.trim().length > 260 || content.length > 50000) {
    return errorResponse("Title, category, heading, summary, or article content exceeds the allowed length.", 400);
  }

  const slug = title
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  if (!slug) return errorResponse("Enter a title that can be used as a blog URL.", 400);
  if (image instanceof File && (image.size <= 0 || image.size > MAX_IMAGE_SIZE || !allowedImageTypes.has(image.type))) {
    return errorResponse("Choose a JPG, PNG, WEBP, or GIF image smaller than 5 MB.", 400);
  }

  let sections: { heading: string; paragraphs: string[] }[];
  if (typeof sectionsInput === "string") {
    let parsedSections: unknown;
    try {
      parsedSections = JSON.parse(sectionsInput);
    } catch {
      return errorResponse("Blog sections are not valid JSON.", 400);
    }
    if (
      !Array.isArray(parsedSections) ||
      parsedSections.length === 0 ||
      parsedSections.length > 30 ||
      !parsedSections.every(isBlogSectionInput)
    ) {
      return errorResponse("Each blog section needs a heading and at least one paragraph.", 400);
    }
    sections = parsedSections.map((section) => ({
      heading: section.heading.trim(),
      paragraphs: section.paragraphs.map((paragraph: string) => paragraph.trim()),
      ...(section.tips?.length ? { tips: section.tips.map((tip) => tip.trim()) } : {}),
    }));
  } else {
    sections = [{
      heading: heading.trim(),
      paragraphs: content.split(/\n\s*\n/).map((paragraph) => paragraph.trim()).filter(Boolean),
    }];
  }
  const completeContent = sections.flatMap((section) => section.paragraphs).join(" ");
  if (completeContent.length > 50000) {
    return errorResponse("Article content must be 50,000 characters or fewer.", 400);
  }

  try {
    await connectToDatabase();
    const existing = await BlogPostModel.findOne({
      slug: originalSlug,
      isDeleted: { $ne: true },
    }).lean();
    if (!existing) return errorResponse("Blog post not found.", 404);
    if (slug !== originalSlug && await BlogPostModel.exists({ slug, isDeleted: { $ne: true } })) {
      return errorResponse("A blog post with this title already exists.", 409);
    }

    let imageUrl = existing.image;
    if (image instanceof File) {
      const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
      const apiKey = process.env.CLOUDINARY_API_KEY;
      const apiSecret = process.env.CLOUDINARY_API_SECRET;
      if (!cloudName || !apiKey || !apiSecret) {
        return errorResponse("Cloudinary is not configured on the server.", 503);
      }
      const timestamp = Math.floor(Date.now() / 1000);
      const folder = "Pestquro/blog";
      const signaturePayload = `folder=${folder}&overwrite=true&public_id=${slug}&timestamp=${timestamp}${apiSecret}`;
      const signature = createHash("sha1").update(signaturePayload).digest("hex");
      const cloudinaryForm = new FormData();
      cloudinaryForm.set("file", image, image.name);
      cloudinaryForm.set("api_key", apiKey);
      cloudinaryForm.set("timestamp", String(timestamp));
      cloudinaryForm.set("folder", folder);
      cloudinaryForm.set("public_id", slug);
      cloudinaryForm.set("overwrite", "true");
      cloudinaryForm.set("signature", signature);
      const uploadResponse = await fetch(
        `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`,
        { method: "POST", body: cloudinaryForm },
      );
      const uploadResult: unknown = await uploadResponse.json();
      if (
        !uploadResponse.ok ||
        typeof uploadResult !== "object" ||
        uploadResult === null ||
        !("secure_url" in uploadResult) ||
        typeof uploadResult.secure_url !== "string"
      ) {
        console.error("Cloudinary image update failed:", uploadResult);
        return errorResponse("Image upload to Cloudinary failed.", 502);
      }
      imageUrl = uploadResult.secure_url;
    }

    const updated = await BlogPostModel.findOneAndUpdate(
      { slug: originalSlug, isDeleted: { $ne: true } },
      {
        $set: {
          slug,
          image: imageUrl,
          title: title.trim(),
          category: category.trim(),
          excerpt: excerpt.trim(),
          readTime: `${Math.max(1, Math.ceil(completeContent.trim().split(/\s+/).length / 200))} min read`,
          sections,
        },
      },
      { new: true, runValidators: true },
    ).lean();
    if (!updated) return errorResponse("Blog post not found.", 404);
    const { _id, __v, createdAt, updatedAt, ...post } = updated;
    return NextResponse.json({ post });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) {
      return errorResponse("A blog post with this title already exists.", 409);
    }
    console.error("Failed to update blog post:", error);
    return errorResponse("Unable to update blog post.", 500);
  }
}

export async function DELETE(request: Request) {
  const { auth } = await import("../../../lib/auth");
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session || session.user.role !== "admin") {
    return errorResponse("Admin authorization required.", 403);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse("Invalid JSON request body.", 400);
  }
  if (typeof body !== "object" || body === null || typeof (body as Record<string, unknown>).slug !== "string") {
    return errorResponse("A blog post slug is required.", 400);
  }
  try {
    await connectToDatabase();
    const post = await BlogPostModel.findOneAndUpdate(
      { slug: (body as { slug: string }).slug, isDeleted: { $ne: true } },
      { $set: { isDeleted: true } },
      { new: true },
    ).select("slug").lean();
    if (!post) return errorResponse("Blog post not found.", 404);
    return NextResponse.json({ deleted: true, slug: post.slug });
  } catch (error) {
    console.error("Failed to delete blog post:", error);
    return errorResponse("Unable to delete blog post.", 500);
  }
}

export async function POST(request: Request) {
  const { auth } = await import("../../../lib/auth");
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session || session.user.role !== "admin") {
    return errorResponse("Admin authorization required.", 403);
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch (error) {
    console.error("Failed to read blog submission:", error);
    return errorResponse("Invalid form submission.", 400);
  }

  const title = form.get("title");
  const slug = form.get("slug");
  const category = form.get("category");
  const excerpt = form.get("excerpt");
  const heading = form.get("heading");
  const content = form.get("content");
  const sectionsInput = form.get("sections");
  const image = form.get("image");

  if (
    typeof title !== "string" ||
    typeof slug !== "string" ||
    typeof category !== "string" ||
    typeof excerpt !== "string" ||
    typeof heading !== "string" ||
    typeof content !== "string" ||
    (sectionsInput !== null && typeof sectionsInput !== "string") ||
    !(image instanceof File)
  ) {
    return errorResponse("All blog fields and a cover image are required.", 400);
  }

  if (!title.trim() || !slug.trim() || !category.trim() || !heading.trim() || !content.trim()) {
    return errorResponse("Blog fields cannot be empty.", 400);
  }
  const expectedSlug = title
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug !== expectedSlug) {
    return errorResponse("The blog URL is invalid. Please check the post title.", 400);
  }
  if (title.trim().length > 150 || category.trim().length > 80 || heading.trim().length > 160 || excerpt.trim().length > 260 || content.length > 50000) {
    return errorResponse("Title, category, heading, summary, or article content exceeds the allowed length.", 400);
  }
  if (image.size <= 0 || image.size > MAX_IMAGE_SIZE || !allowedImageTypes.has(image.type)) {
    return errorResponse("Choose a JPG, PNG, WEBP, or GIF image smaller than 5 MB.", 400);
  }

  let sections: BlogSectionInput[];
  if (typeof sectionsInput === "string") {
    let parsedSections: unknown;
    try {
      parsedSections = JSON.parse(sectionsInput);
    } catch {
      return errorResponse("Blog sections are not valid JSON.", 400);
    }
    if (
      !Array.isArray(parsedSections) ||
      parsedSections.length === 0 ||
      parsedSections.length > 30 ||
      !parsedSections.every(isBlogSectionInput)
    ) {
      return errorResponse("Each blog section needs a heading and at least one paragraph.", 400);
    }
    sections = parsedSections.map((section) => ({
      heading: section.heading.trim(),
      paragraphs: section.paragraphs.map((paragraph) => paragraph.trim()),
      ...(section.tips?.length ? { tips: section.tips.map((tip) => tip.trim()) } : {}),
    }));
  } else {
    sections = [{
      heading: heading.trim(),
      paragraphs: content.split(/\n\s*\n/).map((paragraph) => paragraph.trim()).filter(Boolean),
    }];
  }
  const completeContent = sections.flatMap((section) => section.paragraphs).join(" ");
  if (completeContent.length > 50000) {
    return errorResponse("Article content must be 50,000 characters or fewer.", 400);
  }

  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  if (!cloudName || !apiKey || !apiSecret || !process.env.MONGODB_URI) {
    return errorResponse("MongoDB or Cloudinary is not configured on the server.", 503);
  }

  try {
    await connectToDatabase();
    const existingPost = await BlogPostModel.exists({ slug });
    if (existingPost || blogPosts.some((post) => post.slug === slug)) {
      return errorResponse("A blog post with this title already exists.", 409);
    }

    const timestamp = Math.floor(Date.now() / 1000);
    const folder = "Pestquro/blog";
    const signaturePayload = `folder=${folder}&overwrite=false&public_id=${slug}&timestamp=${timestamp}${apiSecret}`;
    const signature = createHash("sha1").update(signaturePayload).digest("hex");
    const cloudinaryForm = new FormData();
    cloudinaryForm.set("file", image, image.name);
    cloudinaryForm.set("api_key", apiKey);
    cloudinaryForm.set("timestamp", String(timestamp));
    cloudinaryForm.set("folder", folder);
    cloudinaryForm.set("public_id", slug);
    cloudinaryForm.set("overwrite", "false");
    cloudinaryForm.set("signature", signature);

    const uploadResponse = await fetch(
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`,
      { method: "POST", body: cloudinaryForm },
    );
    const uploadResult: unknown = await uploadResponse.json();
    if (!uploadResponse.ok || typeof uploadResult !== "object" || uploadResult === null || !("secure_url" in uploadResult) || typeof uploadResult.secure_url !== "string") {
      console.error("Cloudinary image upload failed:", uploadResult);
      return errorResponse("Image upload to Cloudinary failed.", 502);
    }

    const newPost = await BlogPostModel.create({
      slug,
      image: uploadResult.secure_url,
      title: title.trim(),
      category: category.trim(),
      excerpt: excerpt.trim(),
      publishedAt: new Date().toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
      }),
      readTime: `${Math.max(1, Math.ceil(completeContent.trim().split(/\s+/).length / 200))} min read`,
      sections,
    });

    return NextResponse.json(
      {
        post: {
          slug: newPost.slug,
          image: newPost.image,
          title: newPost.title,
          category: newPost.category,
          excerpt: newPost.excerpt,
          publishedAt: newPost.publishedAt,
          readTime: newPost.readTime,
          sections: newPost.sections,
        },
      },
      { status: 201 },
    );
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) {
      return errorResponse("A blog post with this title already exists.", 409);
    }
    console.error("Failed to save blog post:", error);
    return errorResponse("Unable to save blog post.", 500);
  }
}
