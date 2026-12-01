// Contribution Portal: the Contributor's short form in a dialog ("+ Contribute to this sector" and every field's "Contribute" on the
// Contributor's Sectors page): Title, Field (filled in from the field's button), Description, Attachment, Submit. It sends a new idea
// through the SAME submission the full "Share Your Idea" form uses (the server checks everything again with the shared rules), so it goes
// to review like every other idea: Submitted -> pending review. One attachment: JPEG, PNG or PDF up to 4 MB (the workflow's limit).
import { esc } from "./utils.js";
import { LIMITS, NEW_IDEA, NOT_SURE } from "./lists.js";
import { openDrawer } from "./portal-ui.js";
import { createFieldErrors, REQUIRED } from "./field-errors.js";

export const MAX_FILE = 4 * 1024 * 1024;
export const FILE_TYPES = ["image/jpeg", "image/png", "application/pdf"];
export const FILE_PROBLEM = "Only JPG, PNG or PDF files are allowed (max 4 MB)";

/** Opens the dialog for one sector. Resolves when it closes; onDone({ id, code, title }) after a successful submit. */
export function openContribute({ adapter, sector, fields = [], field = "", doc = document, host = null, onDone = null }) {
  const opt = (v, l) => `<option value="${esc(v)}"${v === (field || NOT_SURE) ? " selected" : ""}>${esc(l)}</option>`;
  const dr = openDrawer({
    title: `Contribute to ${sector.name}`, modal: true, doc, host,
    body: `<form class="rv-pp-form" data-quickform novalidate>
      <label>Title<input name="title" maxlength="${LIMITS.title}" required aria-required="true" autocomplete="off"></label>
      <label>Field<select name="field">${opt(NOT_SURE, "The whole sector (no particular field)")}${fields.map((f) => opt(f.id, f.title)).join("")}</select></label>
      <label>Description<textarea name="description" rows="5" maxlength="${LIMITS.description}" required aria-required="true"></textarea><span class="rv-pp-hint">What is the problem, the idea or the resource, and who does it help?</span></label>
      <label>Attachment (optional)<input type="file" name="file" accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"><span class="rv-pp-hint">One photo or PDF, up to 4 MB.</span></label>
      <div data-qmsg aria-live="polite"></div></form>`,
    foot: '<button type="button" class="btn" data-x="cancel">Cancel</button><button type="button" class="btn primary" data-x="submit">Submit</button>',
  });
  const f = dr.body.querySelector("[data-quickform]"), msg = f.querySelector("[data-qmsg]"), send = dr.foot.querySelector('[data-x="submit"]');
  dr.foot.querySelector('[data-x="cancel"]').addEventListener("click", dr.close);
  const input = (name) => f.querySelector(`[name="${name}"]`); // never form.title: that is the form's own title attribute
  const fileOf = () => (input("file").files && input("file").files[0]) || null;
  // every problem at its field, with the list at the top: the ONE error display of every Contribute form (field-errors.js)
  const errs = createFieldErrors(f, {
    fields: () => [
      { key: "title", label: "Title", control: input("title"), check: () => (input("title").value.trim() ? "" : REQUIRED) },
      { key: "description", label: "Description", control: input("description"), check: () => (input("description").value.trim() ? "" : REQUIRED) },
      { key: "attachment", label: "Attachment", control: input("file"), check: () => { const x = fileOf(); return x && (x.size > MAX_FILE || !FILE_TYPES.includes(x.type)) ? FILE_PROBLEM : ""; } },
      { key: "form", label: "Sending", control: send, box: msg },
    ],
  });
  input("file").addEventListener("change", () => errs.check("attachment"));
  async function submit() {
    const title = input("title").value.trim(), description = input("description").value.trim(), file = fileOf();
    msg.innerHTML = "";
    if (!errs.validate()) return;
    send.disabled = true;
    try {
      const r = await adapter.submit({ kind: NEW_IDEA, refers: false, title, description, sector: sector.slug, robotType: input("field").value || NOT_SURE, categories: [], suitableFor: [], learningPath: "", references: [] }, file || null);
      dr.close();
      if (onDone) await onDone({ id: r.id, code: r.code, title });
    } catch (e) {
      send.disabled = false;
      const text = e && e.status === 401 ? "Please sign in again, then send your idea." : (e && e.message) || "Your idea could not be sent. Please try again.";
      errs.showServer(e && e.status !== 401 && e.fieldErrors && Object.keys(e.fieldErrors).length ? e.fieldErrors : { form: String(text).replace(/\n/g, " ") }, "form");
    }
  }
  send.addEventListener("click", submit);
  f.addEventListener("submit", (e) => { e.preventDefault(); submit(); });
  return dr;
}
