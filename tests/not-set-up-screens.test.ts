// @vitest-environment jsdom
// The five Admin screens (public/cw/js) when their API answers 503 NOT_SET_UP: each shows the app's own message, which names the
// migrations this database lacks (src/lib/schemaGap.ts), instead of a fixed sentence. Any other 503 keeps the screen's own sentence.
// The adapters are fakes; nothing real is contacted.
import { beforeEach, describe, expect, it } from "vitest";
import { ApiError } from "../public/cw/js/api.js";
import { mount as requests } from "../public/cw/js/requests.js";
import { mount as moderation } from "../public/cw/js/moderation.js";
import { mount as sectorForms } from "../public/cw/js/sector-forms.js";
import { mount as plugins } from "../public/cw/js/plugins-admin.js";
import { mount as overview } from "../public/cw/js/overview.js";

const SERVER = (subject: string) => `${subject} not set up on this database yet: migrations 011 to 031 are not applied (Settings > Database setup lists them and how to apply them). Nothing was changed.`;
const fail = (e: unknown) => async () => { throw e; };
const SCREENS = [
  { name: "Publish Requests", mount: requests, adapter: (e: unknown) => ({ formConfig: async () => ({ sectors: [] }), portal: fail(e) }), subject: "Reviewing is", own: "The contribution workflow is not set up yet." },
  { name: "Moderation", mount: moderation, adapter: (e: unknown) => ({ formConfig: async () => ({ sectors: [] }), portal: fail(e) }), subject: "Reviewing is", own: "Reviewing is not set up on this database yet." },
  { name: "Sector Forms", mount: sectorForms, adapter: (e: unknown) => ({ sectorForms: fail(e) }), subject: "Sectors are", own: "Sectors are not set up on this database yet." },
  { name: "Plugins", mount: plugins, adapter: (e: unknown) => ({ plugins: fail(e) }), subject: "Plugins are", own: "Plugins are not set up on this database yet (migrations 030 and 031 are needed)." },
  { name: "Overview", mount: overview, adapter: (e: unknown) => ({ portal: fail(e) }), subject: "Contributions are", own: "Contributions are not set up on this database yet." },
];
let el: HTMLElement;
beforeEach(() => { document.body.innerHTML = '<main id="m"></main>'; el = document.getElementById("m")!; });
const shown = () => (el.querySelector('.cw-n-err, [role="alert"]')?.textContent ?? "").replace(/\s+/g, " ").trim();

describe("the five Admin screens when the database lacks migrations", () => {
  for (const s of SCREENS) {
    it(`${s.name}: shows the app's NOT_SET_UP message (it names the missing migrations)`, async () => {
      await s.mount(el, { adapter: s.adapter(new ApiError(503, "NOT_SET_UP", SERVER(s.subject))) } as never);
      expect(shown()).toContain(SERVER(s.subject));
    });
    it(`${s.name}: any other 503 keeps the screen's own sentence`, async () => {
      await s.mount(el, { adapter: s.adapter(new ApiError(503, "UNREACHABLE", "The database did not answer.")) } as never);
      expect(shown()).toContain(s.own);
    });
  }
});
