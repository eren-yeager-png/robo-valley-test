// The Student Dashboard's two chart forms, plain HTML and CSS (no chart library; the text stays readable at every width):
//   * a 12-week activity heatmap (one teal hue, lighter = less, a neutral cell for a day with nothing), with a legend;
//   * weekly bars for one measure each (steps completed; days active): one series, so the title names it and there is no legend.
// Every value is also in a table behind "Show the numbers" (tooltips never gate a value). Bars show their value on hover and on
// keyboard focus; the newest week and the highest week carry a direct label.
import type { DayCell, WeekPoint } from "../../../lib/student/analytics";
import { fmtDate, fmtDayMonth, plural } from "./parts";

const level = (n: number) => (n <= 0 ? 0 : n === 1 ? 1 : n === 2 ? 2 : n <= 4 ? 3 : 4);
const DAY_NAMES = ["Mon", "", "Wed", "", "Fri", "", ""];
const weekdayLong = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" });

export function ActivityHeatmap({ cells, today, title, unit }: { cells: DayCell[]; today: string; title: string; unit: [string, string] }) {
  const past = cells.filter((c) => !c.future);
  const active = past.filter((c) => c.count > 0);
  const total = past.reduce((n, c) => n + c.count, 0);
  return (
    <figure className="st-chart wide" style={{ margin: 0 }}>
      <h3>{title}</h3>
      <p className="st-note">Active on <b>{plural(active.length, "day", "days")}</b> in the last 12 weeks · {plural(total, unit[0], unit[1])}</p>
      <div className="st-heat-wrap">
        <div className="st-heat-days" aria-hidden="true">{DAY_NAMES.map((d, i) => <span key={i}>{d}</span>)}</div>
        <div className="st-heat" role="img" aria-label={`${title}: active on ${plural(active.length, "day", "days")} in the last 12 weeks. The days are listed under Show the numbers.`}>
          {cells.map((c) => (
            <i key={c.day} className={[c.future ? "future" : `l${level(c.count)}`, c.day === today ? "today" : ""].join(" ").trim()}
               title={c.future ? undefined : `${weekdayLong(c.day)}: ${plural(c.count, unit[0], unit[1])}`} />
          ))}
        </div>
      </div>
      <div className="st-legend" aria-hidden="true">Less <i /><i className="l1" /><i className="l2" /><i className="l3" /><i className="l4" /> More</div>
      <details className="st-table">
        <summary>Show the numbers</summary>
        {active.length ? (
          <table>
            <caption className="sr">{title}: the days with something done</caption>
            <thead><tr><th scope="col">Day</th><th scope="col">{unit[1][0].toUpperCase() + unit[1].slice(1)}</th></tr></thead>
            <tbody>{[...active].reverse().map((c) => <tr key={c.day}><td>{fmtDate(c.day)}</td><td className="n">{c.count}</td></tr>)}</tbody>
          </table>
        ) : <p className="st-note">Nothing recorded in these weeks yet.</p>}
      </details>
    </figure>
  );
}

const niceMax = (v: number) => (v <= 4 ? 4 : v <= 10 ? Math.ceil(v / 2) * 2 : Math.ceil(v / 5) * 5);

export function WeekBars({ title, points, unit, fixedMax, note }: { title: string; points: WeekPoint[]; unit: [string, string]; fixedMax?: number; note: string }) {
  const top = Math.max(0, ...points.map((p) => p.value));
  const max = fixedMax ?? niceMax(top);
  const last = points.length - 1;
  const peak = top > 0 ? points.findIndex((p) => p.value === top) : -1;
  const ticks = new Set([0, 4, 8, last]);
  return (
    <figure className="st-chart" style={{ margin: 0 }}>
      <h3>{title}</h3>
      <p className="st-note">{note}</p>
      <div className="st-bars">
        {[Math.round(max / 2), max].map((g) => ( // whole numbers only (a week has no half days)
          <div className="grid" key={g} style={{ bottom: `calc(${g / max} * (100% - 18px))` }} aria-hidden="true"><span>{g}</span></div>
        ))}
        {points.map((p, i) => {
          const words = `Week of ${fmtDayMonth(p.weekStart)}: ${plural(p.value, unit[0], unit[1])}`;
          return (
            <div className="st-bar-col" key={p.weekStart} tabIndex={0} role="img" aria-label={words}>
              <span className="tip" aria-hidden="true">{words}</span>
              {(i === last || i === peak) && p.value > 0 && <span className="v" aria-hidden="true">{p.value}</span>}
              <i style={{ height: `${Math.min(100, (p.value / max) * 100)}%` }} />
            </div>
          );
        })}
      </div>
      <div className="st-bars-x" aria-hidden="true">{points.map((p, i) => <span key={p.weekStart}>{ticks.has(i) ? fmtDayMonth(p.weekStart) : ""}</span>)}</div>
      <details className="st-table">
        <summary>Show the numbers</summary>
        <table>
          <caption className="sr">{title}, week by week</caption>
          <thead><tr><th scope="col">Week of</th><th scope="col">{unit[1][0].toUpperCase() + unit[1].slice(1)}</th></tr></thead>
          <tbody>{points.map((p) => <tr key={p.weekStart}><td>{fmtDate(p.weekStart)}</td><td className="n">{p.value}</td></tr>)}</tbody>
        </table>
      </details>
    </figure>
  );
}
