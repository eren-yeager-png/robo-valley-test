// Removes ONLY the role portals' demo accounts and their records (scripts/seed-role-portals-demo.mjs) from a LOCAL or PREVIEW copy.
// Same guards as the seed. Real accounts, and every other seed's records, are never touched.
//   DEMO_MODE=1 npm run demo:portals:remove -- --expect-db <database name>             # dry run
//   DEMO_MODE=1 npm run demo:portals:remove -- --expect-db <database name> --apply     # remove them
import { pathToFileURL } from "node:url";
import { main } from "./seed-role-portals-demo.mjs";

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main(process.argv.slice(2), { remove: true }).catch((e) => { console.error(String(e && e.message ? e.message : e)); process.exit(1); });
}
