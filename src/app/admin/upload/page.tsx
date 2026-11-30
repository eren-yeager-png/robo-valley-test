import type { Metadata } from "next";
import { pool } from "../../../lib/db";
import { requireAdminPage } from "../../../lib/adminPage";
import { tableExists } from "../../../lib/adminStats";
import { loadCategories, type ServiceCategory } from "../../../lib/serviceCategories";
import UploadForm from "../_components/UploadForm";
import { Notice, PageHeader } from "../_components/ui";

export const metadata: Metadata = { title: "Upload files | RoboValley admin", robots: { index: false, follow: false } };

// Administrators only (requireAdminPage), so the "+ Add Category" button in the form is only ever shown to an administrator; the
// server checks again when one is added (POST /api/categories).
export default async function UploadPage({ searchParams }: { searchParams?: Promise<{ category?: string }> } = {}) {
  const admin = await requireAdminPage();
  if (admin.mustChangePassword) return null;
  const filesReady = await tableExists(pool, "upload_attachments");
  let categories: ServiceCategory[];
  try {
    categories = await loadCategories(pool, { activeOnly: true, order: "name" }); // the dropdown is alphabetical, like the list it grows into
  } catch {
    console.error("admin upload: could not read the categories");
    return (<><PageHeader title="Upload files" /><Notice kind="error" title="Categories could not be loaded">The database did not answer. Please try again.</Notice></>);
  }
  const asked = (await searchParams)?.category;
  const initial = categories.some((c) => c.slug === asked) ? asked! : "";
  return (
    <>
      <PageHeader title="Upload files" lead="Add school data to one category, or store a document. Every upload is recorded in the history." />
      <UploadForm categories={categories.map((c) => ({ slug: c.slug, name: c.name }))} initialCategory={initial} filesReady={filesReady} />
    </>
  );
}
