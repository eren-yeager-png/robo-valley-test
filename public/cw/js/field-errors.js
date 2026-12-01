// ONE way every RoboValley Contribute form shows what is wrong: the current form (rv-contribution-v2.js, through window.RVFieldErrors),
// "Share Your Idea" (form.js) and the Member portal's quick form (contribute-modal.js). Styles: public/cw/field-errors.css.
//   * At the top, a red box "⚠ N things need your attention before you can send" lists every problem; each line links to its field
//     and moves the focus there.
//   * At each field: a red border and a light red background, and a red message with ⚠ right under it.
//   * After Send, the page scrolls to the FIRST problem (not to the top of the page) and focuses it.
//   * A field's message goes away as soon as the field is fixed. A field is checked when the person leaves it, but only once they have
//     changed it: nothing is red before they touch the form. What they typed is never cleared.
//   * aria-invalid="true" and aria-describedby on every field with a problem; role="alert" on the box.
// Each form describes its fields; their rules stay the form's own (the same rules the server checks again).

export const REQUIRED = "This field is not completed yet";

/** "1 thing needs your attention ..." / "5 things need your attention ...". */
export function summaryTitle(n) {
  return `${n} ${n === 1 ? "thing needs" : "things need"} your attention before you can send`;
}

/**
 * @param {HTMLFormElement} form
 * @param {{ fields: () => Array<Field>, summaryHost?: Element | null }} opts
 *   Field = { key, label, control, box?, controls?, focus?, check? }
 *     key       a name of the field ("title"); server errors use the same names
 *     label     the field's name as the person sees it ("Title")
 *     control   the input, select or textarea (for a group: its first one); gets aria-invalid and aria-describedby
 *     box       the field's frame (its label or fieldset), marked red; by default the control's own label or fieldset
 *     controls  () => every input of a group (radios, checkboxes), all marked
 *     focus     what to focus (when the control itself cannot be focused, e.g. a closed picker's search box)
 *     check     () => the field's problem now ("" when it is fine): used on Send, on leaving the field, and while fixing it
 *   fields() is called every time, so fields that come and go (link rows, photos) are handled.
 */
export function createFieldErrors(form, opts) {
  const doc = form.ownerDocument;
  const fields = () => (opts.fields() || []).filter((f) => f && f.key && f.control);
  const shown = new Map(); // key -> { field, msg, box, message }
  const touched = new Set();
  let summary = null;
  let seq = 0;
  const newId = () => `rv-err-${Date.now().toString(36)}-${++seq}`;
  form.classList.add("rv-err-scope");

  const boxOf = (f) => f.box || f.control.closest("label, fieldset") || f.control;
  const controlsOf = (f) => (f.controls ? f.controls().filter(Boolean) : [f.control]);
  const reduced = () => { try { return doc.defaultView.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return true; } };

  function describe(el, id, on) {
    const ids = (el.getAttribute("aria-describedby") || "").split(/\s+/).filter((x) => x && x !== id);
    if (on) ids.push(id);
    if (ids.length) el.setAttribute("aria-describedby", ids.join(" ")); else el.removeAttribute("aria-describedby");
  }

  function unmark(key) {
    const s = shown.get(key);
    if (!s) return;
    shown.delete(key);
    s.msg.remove();
    if (![...shown.values()].some((o) => o.box === s.box)) s.box.classList.remove("rv-err-field", "rv-err-control");
    for (const c of controlsOf(s.field)) {
      describe(c, s.msg.id, false);
      if (![...shown.values()].some((o) => controlsOf(o.field).includes(c))) c.removeAttribute("aria-invalid");
    }
    if (s.field.focus && !controlsOf(s.field).includes(s.field.focus)) describe(s.field.focus, s.msg.id, false);
  }

  function mark(f, message) {
    unmark(f.key);
    const box = boxOf(f);
    const msg = doc.createElement("span");
    msg.className = "rv-err-msg";
    msg.id = newId();
    const icon = doc.createElement("span");
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = "⚠ ";
    msg.append(icon, doc.createTextNode(message));
    if (box === f.control) box.insertAdjacentElement("afterend", msg); // a lone control: the message right under it
    else box.appendChild(msg); // its label or fieldset: the message at the end, under the field
    box.classList.add(box === f.control ? "rv-err-control" : "rv-err-field"); // a lone input: a red ring, no bar that would move it
    for (const c of controlsOf(f)) {
      c.setAttribute("aria-invalid", "true");
      describe(c, msg.id, true);
    }
    // what gets the focus instead of the control (e.g. a picker's button while its search box is closed) is described by the message
    // too, so a screen reader reads it there; aria-invalid stays on the control (it is not valid on a button)
    if (f.focus && !controlsOf(f).includes(f.focus)) describe(f.focus, msg.id, true);
    shown.set(f.key, { field: f, msg, box, message });
  }

  function goTo(f) {
    const target = f.focus || f.control;
    const behavior = reduced() ? "auto" : "smooth";
    try { boxOf(f).scrollIntoView({ block: "center", behavior }); } catch { /* old browsers */ }
    try { target.focus({ preventScroll: true }); } catch { target.focus(); }
  }

  function order() {
    const keys = fields().map((f) => f.key);
    return [...shown.values()].sort((a, b) => {
      const i = keys.indexOf(a.field.key), j = keys.indexOf(b.field.key);
      return (i < 0 ? 1e6 : i) - (j < 0 ? 1e6 : j);
    });
  }

  /** The box at the top. Made on Send (create); afterwards it follows the fields' messages, and goes when none is left. */
  function renderSummary(create) {
    const items = order();
    if (!items.length) {
      if (summary) { summary.remove(); summary = null; }
      return;
    }
    if (!summary && !create) return; // before Send: messages at the fields only
    if (!summary) {
      summary = doc.createElement("div");
      summary.className = "rv-err-summary";
      summary.setAttribute("role", "alert");
      summary.tabIndex = -1;
      const host = opts.summaryHost || form;
      host.insertBefore(summary, host.firstChild);
    }
    summary.textContent = "";
    const title = doc.createElement("p");
    title.className = "rv-err-summary-title";
    const icon = doc.createElement("span");
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = "⚠ ";
    title.append(icon, doc.createTextNode(summaryTitle(items.length)));
    const list = doc.createElement("ul");
    for (const s of items) {
      const li = doc.createElement("li");
      const a = doc.createElement("a");
      const target = s.field.focus || s.field.control;
      if (!target.id) target.id = newId();
      a.href = `#${target.id}`;
      a.textContent = `${s.field.label} – ${s.message}`;
      a.addEventListener("click", (e) => { e.preventDefault(); goTo(s.field); });
      li.appendChild(a);
      list.appendChild(li);
    }
    summary.append(title, list);
  }

  function recheck(f) {
    const m = f.check ? f.check() : "";
    if (!m) unmark(f.key);
    else if (!shown.has(f.key) || shown.get(f.key).message !== m) mark(f, m);
    renderSummary(false);
  }

  /** The field an event belongs to: its own control first, else the innermost field frame around it. */
  function fieldFor(target) {
    const all = fields();
    const own = all.find((f) => controlsOf(f).includes(target) || f.focus === target);
    if (own) return own;
    let best = null;
    for (const f of all) {
      const b = boxOf(f);
      if (b !== f.control && b.contains(target) && (!best || boxOf(best).contains(b))) best = f;
    }
    return best;
  }

  function onEdit(e) {
    const f = fieldFor(e.target);
    if (!f) return;
    touched.add(f.key);
    if (shown.has(f.key)) recheck(f); // being fixed: the message goes as soon as the answer is right
  }
  form.addEventListener("input", onEdit);
  form.addEventListener("change", onEdit);
  form.addEventListener("focusout", (e) => {
    const f = fieldFor(e.target);
    if (!f || !touched.has(f.key)) return; // never before the person has changed this field
    if (e.relatedTarget && boxOf(f).contains(e.relatedTarget)) return; // still inside the same field (e.g. its other radio)
    recheck(f);
  });

  return {
    /** On Send: checks every field, shows every problem and the box, and moves to the first one. True when everything is fine. */
    validate() {
      const problems = [];
      for (const f of fields()) {
        const m = f.check ? f.check() : "";
        if (m) problems.push([f, m]);
      }
      for (const key of [...shown.keys()]) unmark(key);
      for (const [f, m] of problems) mark(f, m);
      renderSummary(true);
      if (problems.length) goTo(problems[0][0]);
      return problems.length === 0;
    },
    /**
     * Problems the server found ({ key: message }), shown at their fields like the form's own, with the box and the move to the first
     * one. A key no field has goes to `fallbackKey`'s field (e.g. the Send button), so nothing is left as a loose message.
     */
    showServer(map, fallbackKey) {
      const all = fields();
      for (const key of [...shown.keys()]) unmark(key);
      let first = null;
      for (const [key, message] of Object.entries(map || {})) {
        if (!message) continue;
        const f = all.find((x) => x.key === key) || all.find((x) => x.key === fallbackKey);
        if (!f) continue;
        mark(f, shown.has(f.key) ? `${shown.get(f.key).message} ${message}` : String(message));
        first = first || f;
      }
      renderSummary(true);
      if (first) goTo(order()[0].field);
      return Boolean(first);
    },
    /** Checks one field now and shows (or clears) its problem, e.g. right after a wrong file was chosen. */
    check(key) {
      const f = fields().find((x) => x.key === key);
      if (f) { touched.add(key); recheck(f); }
    },
    clear(key) { unmark(key); renderSummary(false); },
    clearAll() { for (const key of [...shown.keys()]) unmark(key); renderSummary(false); touched.clear(); },
    has: (key) => shown.has(key),
    count: () => shown.size,
  };
}
