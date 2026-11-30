"use client";

import { useEffect, useId, useRef, useState } from "react";
import { CATEGORY_DESCRIPTION_MAX, cleanCategoryName, duplicateCategoryMessage, sameNameIn } from "../../../lib/categoryName";

export type AddedCategory = { slug: string; name: string };

/**
 * "+ Add Category" on Upload Files: a small modal dialog with the category's name (required, 2 to 60 characters) and an optional
 * description. Before anything is sent it checks the name with the server's own rules (src/lib/categoryName.ts) and against the
 * categories already loaded, ignoring letter case and surrounding spaces. The server decides (POST /api/categories, administrators
 * only); when it refuses (a name taken meanwhile, no access, not set up) or cannot be reached, the dialog stays open with the message.
 * Accessible: role="dialog", aria-modal, labelled by its heading; focus moves to the name field (again after a refusal) and Tab stays
 * inside; Escape and Cancel close it (not while it is saving). The opener puts focus back on its button.
 */
export default function AddCategoryDialog({ existing, onCancel, onAdded }: {
  existing: readonly AddedCategory[]; onCancel: () => void; onAdded: (c: AddedCategory) => void;
}) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const nameField = useRef<HTMLInputElement>(null);
  const busyRef = useRef(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [nameError, setNameError] = useState("");
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const [focusName, setFocusName] = useState(0); // bumped to put focus on the name field after the next render

  useEffect(() => { nameField.current?.focus(); }, [focusName]);

  // On the whole page while the dialog is open (it is modal): Escape closes it wherever focus is, and Tab cycles through its controls,
  // bringing focus back in if it was lost (a click on the backdrop).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); if (!busyRef.current) onCancel(); return; }
      if (e.key !== "Tab" || !box.current) return;
      const f = Array.from(box.current.querySelectorAll<HTMLElement>("input, textarea, button:not([disabled])"));
      if (!f.length) return;
      const i = f.indexOf(document.activeElement as HTMLElement);
      if (i < 0) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); }
      else if (e.shiftKey && i === 0) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [onCancel]);

  const refuse = (message: string, field: boolean) => { if (field) setNameError(message); else setFormError(message); setFocusName((n) => n + 1); };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busyRef.current) return;
    setFormError("");
    const nm = cleanCategoryName(name);
    if ("error" in nm) return refuse(nm.error, true);
    const same = sameNameIn(existing, nm.name);
    if (same) return refuse(duplicateCategoryMessage(same.name), true);
    setNameError("");
    busyRef.current = true; setBusy(true);
    try {
      const res = await fetch("/api/categories", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: nm.name, description }) });
      const body = (await res.json().catch(() => ({}))) as { success?: boolean; message?: unknown; category?: { slug?: unknown; name?: unknown } };
      if (res.ok && body.success && body.category) { onAdded({ slug: String(body.category.slug), name: String(body.category.name) }); return; }
      // the server's own words: under the name for a name it refused (400, 409), above the buttons for anything else (403, 503, ...)
      refuse(typeof body.message === "string" && body.message ? body.message : "The category could not be added. Please try again.", res.status === 400 || res.status === 409);
    } catch {
      refuse("Network problem. The category was not added.", false);
    } finally {
      busyRef.current = false; setBusy(false);
    }
  }

  return (
    <div className="adm-modal-bg">
      <div ref={box} className="adm-modal" role="dialog" aria-modal="true" aria-labelledby={`${id}-title`}>
        <h2 id={`${id}-title`}>Add a category</h2>
        <form method="post" onSubmit={submit} noValidate>
          <label>Category name
            <input ref={nameField} type="text" name="category-name" value={name} required aria-required="true" autoComplete="off" readOnly={busy}
              aria-invalid={nameError ? true : undefined} aria-describedby={nameError ? `${id}-name-error` : undefined}
              onChange={(e) => { setName(e.target.value); setNameError(""); }} />
          </label>
          {nameError && <p id={`${id}-name-error`} className="adm-field-err" role="alert">{nameError}</p>}
          <label>Description (optional)
            <textarea name="category-description" rows={3} maxLength={CATEGORY_DESCRIPTION_MAX} value={description} readOnly={busy}
              onChange={(e) => setDescription(e.target.value)} />
          </label>
          {formError && <div className="adm-note error" role="alert"><strong>Not added</strong>{formError}</div>}
          <div className="adm-modal-actions">
            <button type="button" className="btn" onClick={onCancel} disabled={busy}>Cancel</button>
            <button type="submit" className="btn primary" disabled={busy}>{busy ? "Adding…" : "Add Category"}</button>
          </div>
        </form>
      </div>
    </div>
  );
}
