// Sample (demo) records in the Student Dashboard: rows flagged is_demo, added only by scripts/seed-student-demo.mjs to a local or
// preview copy. The same rule as the contribution workflow's demo ideas (src/lib/cw/store.ts): never shown while VERCEL_ENV is
// "production", unless DEMO_MODE=1 is set there on purpose. Local and preview copies show them, each with a "Sample" badge.
// And real data always wins: as soon as a section has one real record for the student, that section shows only real records.

export const sampleDataVisible = (env: NodeJS.ProcessEnv = process.env): boolean =>
  !(env.VERCEL_ENV === "production" && !/^(1|true|yes)$/i.test(String(env.DEMO_MODE ?? "")));

/** Real rows when there are any; otherwise the sample rows, but only where sample data may show. */
export function realOrSample<T extends { isDemo: boolean }>(rows: T[], showSamples: boolean): T[] {
  const real = rows.filter((r) => !r.isDemo);
  if (real.length) return real;
  return showSamples ? rows : [];
}
