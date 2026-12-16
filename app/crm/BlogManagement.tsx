"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { BookOpen, LoaderCircle, Pencil, Plus, Trash2, X } from "lucide-react";
import type { BlogPost } from "../blog/posts";

type BlogDraft = {
  originalSlug: string;
  title: string;
  category: string;
  excerpt: string;
  sections: { heading: string; content: string; tips: string }[];
  image: File | null;
};

const emptyDraft: BlogDraft = {
  originalSlug: "",
  title: "",
  category: "",
  excerpt: "",
  sections: [{ heading: "", content: "", tips: "" }],
  image: null,
};

function draftFromPost(post: BlogPost): BlogDraft {
  return {
    originalSlug: post.slug,
    title: post.title,
    category: post.category,
    excerpt: post.excerpt,
    sections: post.sections.map((section) => ({
      heading: section.heading,
      content: section.paragraphs.join("\n\n"),
      tips: section.tips?.join("\n") ?? "",
    })),
    image: null,
  };
}

export default function BlogManagement() {
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [draft, setDraft] = useState<BlogDraft>(emptyDraft);
  const [editing, setEditing] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingSlug, setDeletingSlug] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadPosts = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/blog");
      const result: { posts?: BlogPost[]; error?: string } = await response.json();
      if (!response.ok || !result.posts) throw new Error(result.error ?? "Unable to load blog posts.");
      setPosts(result.posts);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Unable to load blog posts.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPosts();
  }, [loadPosts]);

  function openCreateForm() {
    setDraft(emptyDraft);
    setEditing(false);
    setFormOpen(true);
    setError("");
    setNotice("");
  }

  function openEditForm(post: BlogPost) {
    setDraft(draftFromPost(post));
    setEditing(true);
    setFormOpen(true);
    setError("");
    setNotice("");
  }

  function closeForm() {
    setFormOpen(false);
    setDraft(emptyDraft);
  }

  function setField<K extends keyof BlogDraft>(key: K, value: BlogDraft[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  async function savePost(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    const form = new FormData();
    if (editing) form.set("originalSlug", draft.originalSlug);
    form.set("title", draft.title);
    if (!editing) {
      form.set("slug", draft.title
        .normalize("NFKD")
        .toLowerCase()
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, ""));
    }
    form.set("category", draft.category);
    form.set("excerpt", draft.excerpt);
    form.set("heading", draft.sections[0]?.heading ?? "");
    form.set("content", draft.sections[0]?.content ?? "");
    form.set("sections", JSON.stringify(draft.sections.map((section) => ({
      heading: section.heading,
      paragraphs: section.content.split(/\n\s*\n/).map((paragraph) => paragraph.trim()).filter(Boolean),
      ...(section.tips.trim()
        ? { tips: section.tips.split("\n").map((tip) => tip.trim()).filter(Boolean) }
        : {}),
    }))));
    if (draft.image) form.set("image", draft.image);

    try {
      const response = await fetch("/api/blog", {
        method: editing ? "PATCH" : "POST",
        body: form,
      });
      const result: { post?: BlogPost; error?: string } = await response.json();
      if (!response.ok || !result.post) throw new Error(result.error ?? "Unable to save blog post.");
      closeForm();
      await loadPosts();
      setNotice(editing ? "Blog post updated." : "Blog post created.");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Unable to save blog post.");
    } finally {
      setSaving(false);
    }
  }

  function updateSection(index: number, field: "heading" | "content" | "tips", value: string) {
    setDraft((current) => ({
      ...current,
      sections: current.sections.map((section, sectionIndex) =>
        sectionIndex === index ? { ...section, [field]: value } : section,
      ),
    }));
  }

  function addSection() {
    setDraft((current) => ({ ...current, sections: [...current.sections, { heading: "", content: "", tips: "" }] }));
  }

  function removeSection(index: number) {
    setDraft((current) => ({
      ...current,
      sections: current.sections.filter((_, sectionIndex) => sectionIndex !== index),
    }));
  }

  async function deletePost(post: BlogPost) {
    if (!window.confirm(`Delete “${post.title}” from the blog?`)) return;
    setDeletingSlug(post.slug);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/blog", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: post.slug }),
      });
      const result: { error?: string } = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Unable to delete blog post.");
      setPosts((current) => current.filter((item) => item.slug !== post.slug));
      setNotice("Blog post deleted.");
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Unable to delete blog post.");
    } finally {
      setDeletingSlug("");
    }
  }

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-emerald-700">Content management</p>
          <h2 className="mt-1 text-2xl font-black tracking-tight sm:text-3xl">Blog</h2>
          <p className="mt-2 text-sm text-slate-600">Create, edit, and remove articles published on the website.</p>
        </div>
        <button
          type="button"
          onClick={openCreateForm}
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-3 text-sm font-bold text-white"
        >
          <Plus size={17} />Create a blog
        </button>
      </header>

      {error && <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm font-semibold text-red-700">{error}</p>}
      {notice && <p role="status" className="rounded-xl bg-emerald-50 p-4 text-sm font-semibold text-emerald-800">{notice}</p>}
      {loading ? (
        <p className="flex items-center gap-2 text-sm text-slate-600"><LoaderCircle className="animate-spin" size={17} />Loading articles...</p>
      ) : posts.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <BookOpen className="mx-auto text-slate-400" size={32} />
          <p className="mt-3 font-bold">No blog posts yet.</p>
          <button type="button" onClick={openCreateForm} className="mt-4 font-bold text-emerald-700">Create your first blog</button>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="hidden grid-cols-[minmax(0,1fr)_150px_180px] gap-4 border-b bg-slate-50 px-5 py-3 text-xs font-black uppercase tracking-wide text-slate-500 md:grid">
            <span>Article</span><span>Category</span><span>Actions</span>
          </div>
          <div className="divide-y divide-slate-100">
            {posts.map((post) => (
              <article key={post.slug} className="grid gap-4 px-5 py-4 md:grid-cols-[minmax(0,1fr)_150px_180px] md:items-center">
                <div className="flex min-w-0 items-center gap-4">
                  <img src={post.image} alt="" className="size-16 shrink-0 rounded-xl object-cover" />
                  <div className="min-w-0">
                    <h3 className="truncate font-black">{post.title}</h3>
                    <p className="mt-1 line-clamp-2 text-sm text-slate-500">{post.excerpt}</p>
                    <p className="mt-1 text-xs text-slate-400">/{post.slug}</p>
                  </div>
                </div>
                <span className="text-sm font-semibold text-slate-600">{post.category}</span>
                <div className="flex flex-wrap gap-2">
                  <a href={`/blog/${post.slug}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50">
                    <BookOpen size={15} />View
                  </a>
                  <button type="button" onClick={() => openEditForm(post)} className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50">
                    <Pencil size={15} />Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => void deletePost(post)}
                    disabled={deletingSlug === post.slug}
                    className="inline-flex items-center gap-2 rounded-lg border border-red-100 px-3 py-2 text-sm font-bold text-red-700 hover:bg-red-50 disabled:opacity-50"
                  >
                    {deletingSlug === post.slug ? <LoaderCircle className="animate-spin" size={15} /> : <Trash2 size={15} />}Delete
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}

      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-950/60 p-4 sm:p-8" role="dialog" aria-modal="true" aria-labelledby="blog-editor-title">
          <form onSubmit={savePost} className="my-auto w-full max-w-3xl space-y-5 rounded-3xl bg-white p-5 shadow-2xl sm:p-8">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-emerald-700">Blog editor</p>
                <h2 id="blog-editor-title" className="mt-1 text-2xl font-black">{editing ? "Edit blog" : "Create a blog"}</h2>
              </div>
              <button type="button" onClick={closeForm} aria-label="Close editor" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X size={20} /></button>
            </div>
            {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="text-sm font-bold text-slate-700">Title
                <input required maxLength={150} value={draft.title} onChange={(event) => setField("title", event.target.value)} className="mt-1.5 w-full rounded-xl border px-3 py-2.5 font-normal" />
              </label>
              <label className="text-sm font-bold text-slate-700">Category
                <input required maxLength={80} value={draft.category} onChange={(event) => setField("category", event.target.value)} className="mt-1.5 w-full rounded-xl border px-3 py-2.5 font-normal" />
              </label>
            </div>
            <label className="block text-sm font-bold text-slate-700">Summary
              <textarea required maxLength={260} rows={3} value={draft.excerpt} onChange={(event) => setField("excerpt", event.target.value)} className="mt-1.5 w-full rounded-xl border px-3 py-2.5 font-normal" />
            </label>
            <label className="block text-sm font-bold text-slate-700">Cover image {editing && <span className="font-normal text-slate-500">(optional to keep current)</span>}
              <input required={!editing} type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={(event) => setField("image", event.target.files?.[0] ?? null)} className="mt-1.5 block w-full rounded-xl border p-2 text-sm font-normal" />
            </label>
            <div className="space-y-4">
              {draft.sections.map((section, index) => (
                <fieldset key={index} className="space-y-3 rounded-2xl border border-slate-200 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <legend className="px-1 text-sm font-black text-slate-800">Section {index + 1}</legend>
                    {draft.sections.length > 1 && (
                      <button type="button" onClick={() => removeSection(index)} className="text-xs font-bold text-red-700">Remove section</button>
                    )}
                  </div>
                  <label className="block text-sm font-bold text-slate-700">Heading
                    <input required maxLength={160} value={section.heading} onChange={(event) => updateSection(index, "heading", event.target.value)} className="mt-1.5 w-full rounded-xl border px-3 py-2.5 font-normal" />
                  </label>
                  <label className="block text-sm font-bold text-slate-700">Content
                    <textarea required rows={5} value={section.content} onChange={(event) => updateSection(index, "content", event.target.value)} placeholder="Separate paragraphs with a blank line." className="mt-1.5 w-full rounded-xl border px-3 py-2.5 font-normal" />
                  </label>
                  <label className="block text-sm font-bold text-slate-700">Tips <span className="font-normal text-slate-500">(optional, one per line)</span>
                    <textarea rows={3} value={section.tips} onChange={(event) => updateSection(index, "tips", event.target.value)} className="mt-1.5 w-full rounded-xl border px-3 py-2.5 font-normal" />
                  </label>
                </fieldset>
              ))}
              <button type="button" onClick={addSection} className="rounded-xl border border-emerald-200 px-4 py-2 text-sm font-bold text-emerald-800 hover:bg-emerald-50">Add section</button>
            </div>
            <div className="flex justify-end gap-3 border-t pt-4">
              <button type="button" onClick={closeForm} className="rounded-xl border px-4 py-2.5 text-sm font-bold text-slate-700">Cancel</button>
              <button type="submit" disabled={saving} className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50">
                {saving && <LoaderCircle className="animate-spin" size={16} />}{saving ? "Saving..." : editing ? "Save changes" : "Publish blog"}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
