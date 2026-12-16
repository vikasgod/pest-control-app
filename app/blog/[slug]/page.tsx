import type { Metadata } from "next";
import CustomBlogArticle from "../../../components/customBlogArticle";
import { blogPosts, type BlogPost } from "../posts";
import { connectToDatabase } from "../../../lib/mongodb";
import BlogPostModel from "../../../models/BlogPost";

export const dynamic = "force-dynamic";

type BlogArticlePageProps = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({
  params,
}: BlogArticlePageProps): Promise<Metadata> {
  const { slug } = await params;
  await connectToDatabase();
  const post = await BlogPostModel.findOne({ slug }).select("title excerpt isDeleted").lean();
  if (post?.isDeleted) return { title: "Pestquro Journal | Pest prevention guides" };
  const details = post ?? blogPosts.find((item) => item.slug === slug);
  return details
    ? { title: `${details.title} | Pestquro Journal`, description: details.excerpt }
    : { title: "Pestquro Journal | Pest prevention guides" };
}

export default async function BlogArticlePage({
  params,
}: BlogArticlePageProps) {
  const { slug } = await params;
  await connectToDatabase();
  const storedPost = await BlogPostModel.findOne({
    slug,
    isDeleted: { $ne: true },
  }).lean();
  const initialPost: BlogPost | null = storedPost
    ? {
        slug: storedPost.slug,
        image: storedPost.image,
        title: storedPost.title,
        category: storedPost.category,
        excerpt: storedPost.excerpt,
        publishedAt: storedPost.publishedAt,
        readTime: storedPost.readTime,
        sections: storedPost.sections.map((section: BlogPost["sections"][number]) => ({
          heading: section.heading,
          paragraphs: section.paragraphs,
          ...(section.tips?.length ? { tips: section.tips } : {}),
        })),
      }
    : null;
  return <CustomBlogArticle slug={slug} initialPost={initialPost} />;
}
