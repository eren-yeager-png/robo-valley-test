// @vitest-environment jsdom
// The upload form in the browser: instant validation feedback, progress, server messages, preview and Make live.
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: h.refresh, push: vi.fn(), replace: vi.fn() }) }));

import UploadForm from "../src/app/admin/_components/UploadForm";

const CATS = [{ slug: "atl-labs", name: "ATL Labs" }, { slug: "stem-labs", name: "STEM Labs" }];

class FakeXhr {
  static last: FakeXhr;
  upload: { onprogress?: (e: unknown) => void } = {};
  onload?: () => void; onerror?: () => void;
  status = 0; responseText = ""; method = ""; url = ""; sent: FormData | null = null;
  open(method: string, url: string) { this.method = method; this.url = url; FakeXhr.last = this; }
  send(body: FormData) { this.sent = body; }
  progress(loaded: number, total: number) { act(() => this.upload.onprogress?.({ lengthComputable: true, loaded, total })); }
  reply(status: number, body: unknown) { this.status = status; this.responseText = JSON.stringify(body); act(() => this.onload?.()); }
}

const file = (name: string, size = 10) => new File([new Uint8Array(size)], name);
const choose = (f: File) => fireEvent.change(screen.getByLabelText("File to upload"), { target: { files: [f] } });

beforeEach(() => { vi.stubGlobal("XMLHttpRequest", FakeXhr); h.refresh.mockReset(); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("upload form", () => {
  it("gives validation feedback before anything is sent", () => {
    render(<UploadForm categories={CATS} initialCategory="" filesReady />);
    choose(file("virus.exe"));
    expect(screen.getByRole("alert").textContent).toContain("not allowed");
    expect((screen.getByRole("button", { name: "Upload and preview" }) as HTMLButtonElement).disabled).toBe(true);
    choose(file("empty.csv", 0));
    expect(screen.getByRole("alert").textContent).toContain("empty");
    choose(file("huge.xlsx", 11 * 1024 * 1024));
    expect(screen.getByRole("alert").textContent).toContain("more than");
    expect(FakeXhr.last).toBeUndefined();
  });

  it("asks for a category before a dataset upload", () => {
    render(<UploadForm categories={CATS} initialCategory="" filesReady />);
    choose(file("schools.xlsx"));
    fireEvent.click(screen.getByRole("button", { name: "Upload and preview" }));
    expect(screen.getByRole("alert").textContent).toContain("Choose which category");
    expect(FakeXhr.last).toBeUndefined();
  });

  it("uploads a dataset with the chosen category, shows progress and a preview, then makes it live through the confirm route", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ success: true }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal("confirm", () => true);
    render(<UploadForm categories={CATS} initialCategory="stem-labs" filesReady />);
    choose(file("schools.xlsx"));
    fireEvent.click(screen.getByRole("button", { name: "Upload and preview" }));
    const x = FakeXhr.last;
    expect(x.method).toBe("POST");
    expect(x.url).toBe("/api/services/upload");
    expect(x.sent!.get("category")).toBe("stem-labs");
    expect((x.sent!.get("file") as File).name).toBe("schools.xlsx");
    x.progress(50, 100);
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("50");
    x.reply(200, { success: true, datasetId: "7", filename: "schools.xlsx", category: { name: "STEM Labs" }, rowCount: 2, invalidRowCount: 1, invalidRows: [{ row: 4, reason: "bad pin" }],
      preview: [{ schoolName: "ZP School", state: "AP", district: "Guntur", pincode: "522001" }] });
    expect(await screen.findByText("Preview: schools.xlsx")).toBeTruthy();
    expect(screen.getByText("ZP School")).toBeTruthy();
    expect(screen.getByText(/Row 4: bad pin/)).toBeTruthy();
    expect(h.refresh).toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Make live" }));
    await waitFor(() => expect(screen.getByText("Now live")).toBeTruthy());
    expect(fetchMock).toHaveBeenCalledWith("/api/services/upload/confirm", expect.objectContaining({ method: "POST", body: JSON.stringify({ datasetId: "7" }) }));
  });

  it("shows the server's message when an upload is rejected", () => {
    render(<UploadForm categories={CATS} initialCategory="atl-labs" filesReady />);
    choose(file("schools.xlsx"));
    fireEvent.click(screen.getByRole("button", { name: "Upload and preview" }));
    FakeXhr.last.reply(400, { success: false, message: "Required column PIN code was not found." });
    expect(screen.getByRole("alert").textContent).toContain("Required column PIN code");
    expect(screen.queryByText(/Preview:/)).toBeNull();
  });

  it("stores another file through the attachments API and offers a download and any duplicate warning", () => {
    render(<UploadForm categories={CATS} initialCategory="" filesReady />);
    fireEvent.click(screen.getByRole("tab", { name: "Other file (stored only)" }));
    choose(file("notes.pdf"));
    fireEvent.click(screen.getByRole("button", { name: "Store file" }));
    expect(FakeXhr.last.url).toBe("/api/admin/attachments");
    expect(FakeXhr.last.sent!.has("category")).toBe(false);
    FakeXhr.last.reply(201, { success: true, attachment: { key: "a".repeat(32), filename: "notes.pdf", type: "pdf", size: 10 }, warning: "A file with identical contents was already uploaded." });
    expect(screen.getByRole("link", { name: "Download" }).getAttribute("href")).toBe(`/api/admin/attachments/${"a".repeat(32)}`);
    expect(screen.getByText(/identical contents/)).toBeTruthy();
  });

  it("applies the 4 MB limit to other files and shows a setup notice instead of the form when storage is missing", () => {
    const { unmount } = render(<UploadForm categories={CATS} initialCategory="" filesReady />);
    fireEvent.click(screen.getByRole("tab", { name: "Other file (stored only)" }));
    choose(file("big.pdf", 5 * 1024 * 1024));
    expect(screen.getByRole("alert").textContent).toContain("more than");
    unmount();
    render(<UploadForm categories={CATS} initialCategory="" filesReady={false} />);
    fireEvent.click(screen.getByRole("tab", { name: "Other file (stored only)" }));
    expect(screen.getByText("File storage is not set up yet")).toBeTruthy();
    expect(screen.queryByLabelText("File to upload")).toBeNull();
  });

  it("reports a network failure without claiming success", () => {
    render(<UploadForm categories={CATS} initialCategory="atl-labs" filesReady />);
    choose(file("schools.csv"));
    fireEvent.click(screen.getByRole("button", { name: "Upload and preview" }));
    act(() => FakeXhr.last.onerror?.());
    expect(screen.getByRole("alert").textContent).toContain("Network problem");
  });

  it("shows the upload report: rows read, added, duplicates, rejected, possible duplicates, examples with row numbers and the CSV link", async () => {
    render(<UploadForm categories={CATS} initialCategory="atl-labs" filesReady />);
    choose(file("schools.xlsx"));
    fireEvent.click(screen.getByRole("button", { name: "Upload and preview" }));
    FakeXhr.last.reply(200, {
      success: true, datasetId: "9", filename: "schools.xlsx", category: { name: "ATL Labs" }, rowCount: 9699, invalidRowCount: 284, invalidRows: [{ row: 12, rowNumber: 12, reason: "Pincode must be 6 digits", sheet: "North" }],
      preview: [{ schoolName: "ZP School", state: "AP", district: "Guntur", pincode: "522001" }],
      report: {
        rowsRead: 10000, added: 9699, duplicatesSkipped: 17, rowsFilled: 2, conflictRows: 3, rejected: 284, possibleDuplicates: 25, hiddenRowsRead: 4, repeatedHeaders: 1, sheets: ["North", "South"],
        examples: { merged: [{ sheet: "South", row: 4909, keptRow: 88, reason: "same UDISE code (names differ)", filled: [], conflicts: [{ column: "district", kept: "A", skipped: "B" }] }], possible: [{ row: 210, otherRow: 4, reason: "same name and PIN code but a different UDISE code; kept as a separate school" }] },
        url: "/api/admin/datasets/9/report",
      },
    });
    expect(await screen.findByText("Upload report")).toBeTruthy();
    expect(screen.getByText(/Rows read: 10,000/)).toBeTruthy();
    expect(screen.getByText(/New unique schools added: 9,699/)).toBeTruthy();
    expect(screen.getByText(/Duplicates skipped.*: 17/)).toBeTruthy();
    expect(screen.getByText(/Rows rejected.*: 284/)).toBeTruthy();
    expect(screen.getByText(/Possible duplicates to review.*: 25/)).toBeTruthy();
    expect(screen.getByText(/4 rows are hidden in the spreadsheet.*read like every other row/)).toBeTruthy();
    expect(screen.getByText(/1 repeated header rows were skipped/)).toBeTruthy();
    expect(screen.getByText(/Row 4909 skipped, kept row 88/)).toBeTruthy();
    expect(screen.getByText(/Row 210 and row 4:/)).toBeTruthy();
    expect(screen.getByText(/North, Row 12: Pincode must be 6 digits/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Download the full report (CSV)" }).getAttribute("href")).toBe("/api/admin/datasets/9/report");
    expect(screen.getByText(/9,699 unique schools/)).toBeTruthy();
  });

  it("says 'No changes' (and offers no Make live) when the file is identical to the live data", () => {
    render(<UploadForm categories={CATS} initialCategory="atl-labs" filesReady />);
    choose(file("schools.xlsx"));
    fireEvent.click(screen.getByRole("button", { name: "Upload and preview" }));
    FakeXhr.last.reply(200, { success: true, unchanged: true, datasetId: "7", message: "This file is identical to the data that is already live for this category. No changes were made." });
    expect(screen.getByText("No changes")).toBeTruthy();
    expect(screen.getByText(/identical to the data that is already live/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Make live" })).toBeNull();
    expect(screen.queryByText(/Preview:/)).toBeNull();
  });
});

describe("+ Add Category (next to the category dropdown)", () => {
  const addButton = () => screen.getByRole("button", { name: "+ Add Category" }) as HTMLButtonElement;
  const dropdown = () => screen.getByRole("combobox") as HTMLSelectElement;
  const options = () => Array.from(dropdown().options).map((o) => o.textContent);
  const dialog = () => screen.queryByRole("dialog");
  const nameField = () => screen.getByLabelText("Category name") as HTMLInputElement;
  const type = (v: string) => fireEvent.change(nameField(), { target: { value: v } });
  const save = () => fireEvent.click(screen.getByRole("button", { name: "Add Category" }));
  const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  const open = (cats = CATS) => { render(<UploadForm categories={cats} initialCategory="" filesReady />); fireEvent.click(addButton()); };

  it("is a primary (green) button right after the dropdown, and opens an accessible dialog with focus in the name field", () => {
    render(<UploadForm categories={CATS} initialCategory="" filesReady />);
    expect(dropdown().closest("label")!.nextElementSibling).toBe(addButton());
    expect(addButton().className).toBe("btn primary");
    expect(addButton().getAttribute("aria-haspopup")).toBe("dialog");
    expect(dialog()).toBeNull();
    fireEvent.click(addButton());
    const d = screen.getByRole("dialog", { name: "Add a category" });
    expect(d.getAttribute("aria-modal")).toBe("true");
    expect(document.activeElement).toBe(nameField());
    expect(nameField().required).toBe(true);
    expect(screen.getByLabelText("Description (optional)").tagName).toBe("TEXTAREA");
    expect(screen.getByRole("button", { name: "Cancel" })).toBeTruthy();
    // only for school data: the "Other file" tab has no category, so no button either
    fireEvent.keyDown(nameField(), { key: "Escape" });
    fireEvent.click(screen.getByRole("tab", { name: "Other file (stored only)" }));
    expect(screen.queryByRole("button", { name: "+ Add Category" })).toBeNull();
  });

  it("checks the name before anything is sent: empty, too short, too long, and a name already in the list (any case, spaces around)", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    open();
    save();
    expect(screen.getByRole("alert").textContent).toBe("Enter a category name.");
    expect(nameField().getAttribute("aria-invalid")).toBe("true");
    expect(nameField().getAttribute("aria-describedby")).toBe(screen.getByRole("alert").id);
    type("   "); save();
    expect(screen.getByRole("alert").textContent).toBe("Enter a category name.");
    type("A"); save();
    expect(screen.getByRole("alert").textContent).toBe("The category name needs at least 2 characters.");
    type("x".repeat(61)); save();
    expect(screen.getByRole("alert").textContent).toBe("The category name can have at most 60 characters.");
    type("  atl LABS "); save();
    expect(screen.getByRole("alert").textContent).toBe('A category named "ATL Labs" already exists.');
    type("stem labs"); save();
    expect(screen.getByRole("alert").textContent).toBe('A category named "STEM Labs" already exists.');
    type("Business Tools");
    expect(screen.queryByRole("alert")).toBeNull(); // typing clears the message
    expect(fetchMock).not.toHaveBeenCalled();
    expect(dialog()).not.toBeNull();
  });

  it("adds it: Adding… while saving, then the dialog closes, the dropdown has it alphabetically and chosen, a toast says so, focus is back on the button", async () => {
    let answer!: (r: Response) => void;
    const fetchMock = vi.fn(() => new Promise<Response>((r) => { answer = r; }));
    vi.stubGlobal("fetch", fetchMock);
    open([{ slug: "3d-printing-facilities", name: "3D Printing Facilities" }, { slug: "atl-labs", name: "ATL Labs" }, { slug: "stem-labs", name: "STEM Labs" }]); // as the page sends them
    type("  business tools  ");
    fireEvent.change(screen.getByLabelText("Description (optional)"), { target: { value: "Tools for school businesses." } });
    save();
    const busy = screen.getByRole("button", { name: "Adding…" }) as HTMLButtonElement;
    expect(busy.disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Cancel" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.keyDown(nameField(), { key: "Escape" }); // not while it is saving
    expect(dialog()).not.toBeNull();
    expect(fetchMock).toHaveBeenCalledWith("/api/categories", expect.objectContaining({ method: "POST", body: JSON.stringify({ name: "business tools", description: "Tools for school businesses." }) }));
    await act(async () => { answer(reply(201, { success: true, category: { id: 9, slug: "business-tools", name: "business tools", description: "Tools for school businesses." }, message: "Category 'business tools' added" })); });
    await waitFor(() => expect(dialog()).toBeNull());
    expect(options()).toEqual(["Choose a category…", "3D Printing Facilities", "ATL Labs", "business tools", "STEM Labs"]);
    expect(dropdown().value).toBe("business-tools");
    const toast = screen.getByText("Category 'business tools' added");
    expect(toast.closest('[role="status"]')).not.toBeNull();
    expect(document.activeElement).toBe(addButton());
    // and a file can go into it straight away
    choose(file("schools.csv"));
    fireEvent.click(screen.getByRole("button", { name: "Upload and preview" }));
    expect(FakeXhr.last.sent!.get("category")).toBe("business-tools");
  });

  it("also clears the 'choose a category' message once the new category is chosen", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => reply(201, { success: true, category: { id: 9, slug: "business-tools", name: "Business Tools", description: "" } })));
    render(<UploadForm categories={CATS} initialCategory="" filesReady />);
    choose(file("schools.xlsx"));
    fireEvent.click(screen.getByRole("button", { name: "Upload and preview" }));
    expect(screen.getByRole("alert").textContent).toContain("Choose which category");
    fireEvent.click(addButton());
    type("Business Tools"); save();
    await waitFor(() => expect(dialog()).toBeNull());
    expect(screen.queryByText(/Choose which category/)).toBeNull();
  });

  it.each([
    [409, { success: false, error: "DUPLICATE", message: 'A category named "Business Tools" already exists.' }],
    [403, { success: false, error: "FORBIDDEN", message: "You do not have access to this." }],
    [503, { success: false, error: "NOT_SET_UP", message: "Categories are not set up yet. Contact your developer." }],
  ])("a %i keeps the dialog open with the server's message, and adds nothing", async (status, body) => {
    vi.stubGlobal("fetch", vi.fn(async () => reply(status, body)));
    open();
    type("Business Tools"); save();
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain(body.message));
    expect(dialog()).not.toBeNull();
    expect(screen.getByRole("button", { name: "Add Category" })).toBeTruthy(); // ready to try again
    expect(document.activeElement).toBe(nameField());
    expect(options()).toEqual(["Choose a category…", "ATL Labs", "STEM Labs"]);
    expect(screen.queryByText(/^Category '.*' added$/)).toBeNull(); // no toast
  });

  it("a network failure keeps the dialog open too", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("Failed to fetch"); }));
    open();
    type("Business Tools"); save();
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("Network problem. The category was not added."));
    expect(dialog()).not.toBeNull();
  });

  it("Escape and Cancel close it without sending anything, and focus goes back to the button; Tab stays inside", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    open();
    type("Half typed");
    fireEvent.keyDown(nameField(), { key: "Escape" });
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(addButton());
    fireEvent.click(addButton());
    expect(nameField().value).toBe(""); // a fresh dialog
    const add = screen.getByRole("button", { name: "Add Category" });
    add.focus();
    fireEvent.keyDown(add, { key: "Tab" });
    expect(document.activeElement).toBe(nameField()); // from the last control back to the first
    fireEvent.keyDown(nameField(), { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(add);
    add.blur(); // focus lost (e.g. a click on the backdrop): Tab brings it back into the dialog, Escape still closes it
    fireEvent.keyDown(document.body, { key: "Tab" });
    expect(document.activeElement).toBe(nameField());
    nameField().blur();
    expect(document.activeElement).toBe(document.body);
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(addButton());
    fireEvent.click(addButton());
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(addButton());
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
