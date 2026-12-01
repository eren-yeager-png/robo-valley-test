// Removes the Student Dashboard's SAMPLE records (scripts/seed-student-demo.mjs) from a LOCAL or PREVIEW copy: the four sample
// accounts at demo.robovalley.test and every Student Dashboard row marked is_demo. Real records are never touched.
//   DEMO_MODE=1 npm run demo:student:remove -- --expect-db <database name>            # dry run: says what it would remove
//   DEMO_MODE=1 npm run demo:student:remove -- --expect-db <database name> --apply    # remove it
// Same refusals as the seed (DEMO_MODE=1, not production, the named database, local or --preview-host, every migration applied).
import { pathToFileURL } from "node:url";
import { main } from "./seed-student-demo.mjs";

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2), { remove: true }).catch((e) => { console.error(String(e && e.message ? e.message : e)); process.exit(1); });
}
