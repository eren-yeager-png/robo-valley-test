// The role portals' building blocks: summary cards, panels (list, horizontal bars, columns), tables that stack on phones, and the
// friendly empty state. Synchronous and free of hooks, so they work in Server Components. Text only from code (sample data or labels):
// React escapes it.
import type { Block, Inner, Panel } from "../../../lib/portals/samples";

/** "~ok:Text" -> a status pill, "!b:Label" -> a sample action button (not connected), anything else -> the text. */
export function Cell({ v }: { v: string }) {
  if (v.startsWith("~")) {
    const i = v.indexOf(":");
    const tone = v.slice(1, i);
    return <span className={`rvp-pill${["ok", "warn", "bad", "info"].includes(tone) ? " " + tone : ""}`}>{v.slice(i + 1)}</span>;
  }
  if (v.startsWith("!b:")) return <button type="button" className="rvp-sm" disabled title="Sample page: not connected yet">{v.slice(3)}</button>;
  return <>{v}</>;
}

export function Kpis({ items, empty = false }: { items: Array<[string, string, string?]>; empty?: boolean }) {
  return (
    <div className="rvp-kp">
      {items.map(([n, l, e]) => (
        <div key={l}>
          <b className={empty ? "na" : undefined} aria-label={empty ? "no data yet" : undefined}>{n}</b>
          <span>{l}</span>
          {e && <em>{e}</em>}
          {empty && <small>No data yet</small>}
        </div>
      ))}
    </div>
  );
}

function InnerView({ inner }: { inner: Inner }) {
  if ("list" in inner) {
    return <ul className="rvp-li">{inner.list.map(([l, r]) => <li key={l}><span>{l}</span><Cell v={r} /></li>)}</ul>;
  }
  if ("bars" in inner) {
    const max = Math.max(1, ...inner.bars.map((b) => b[1]));
    return (
      <ul className="rvp-hb">
        {inner.bars.map(([l, v, shown]) => (
          <li key={l}><span>{l}</span><span className="tr" aria-hidden="true"><i style={{ width: `${Math.round((v / max) * 100)}%` }} /></span><span className="v">{shown ?? v}</span></li>
        ))}
      </ul>
    );
  }
  const max = Math.max(1, ...inner.cols.map((c) => c[1]));
  return (
    <div className="rvp-cols" role="img" aria-label={inner.cols.map(([l, v]) => `${l}: ${v}`).join(", ")}>
      {inner.cols.map(([l, v]) => <div key={l}><i style={{ height: `${Math.round((v / max) * 85)}%`, ...(inner.color ? { background: inner.color } : {}) }} />{l}</div>)}
    </div>
  );
}

export function PanelView({ p }: { p: Panel }) {
  return <section className="rvp-pn"><h2>{p.title}</h2><InnerView inner={p} /></section>;
}

/** A panel with nothing in it yet (a real account): its title and one plain sentence. */
export function EmptyPanel({ title, text }: { title: string; text: string }) {
  return <section className="rvp-pn"><h2>{title}</h2><p className="muted rvp-none">{text}</p></section>;
}

/** A module with nothing to show yet: plain words for the person, never table names or developer notes. */
export function EmptyModule({ text }: { text: string }) {
  return (
    <section className="state" aria-labelledby="rvp-empty">
      <h2 id="rvp-empty">Nothing here yet</h2>
      <p className="muted">{text}</p>
    </section>
  );
}

export function Blocks({ blocks }: { blocks: Block[] }) {
  return (
    <>
      {blocks.map((b, i) => {
        switch (b.k) {
          case "kpis": return <Kpis key={i} items={b.items} />;
          case "panels": return <div key={i} className={b.panels.length > 1 ? "rvp-g2" : undefined}>{b.panels.map((p) => <PanelView key={p.title} p={p} />)}</div>;
          case "actions": return <div key={i} className="rvp-acts">{b.items.map((a) => <button key={a} type="button" className="rvp-sm pri" disabled title="Sample page: not connected yet">{a}</button>)}</div>;
          case "note": return <p key={i} className="rvp-note">{b.text}</p>;
          case "checks": return (
            <fieldset key={i} className="rvp-checks" disabled><legend>{b.title}</legend>
              {b.items.map(([l, c]) => <label key={l}><input type="checkbox" defaultChecked={c} /> {l}</label>)}
            </fieldset>
          );
          case "table": return (
            <div key={i} className="rvp-tw">
              <table className="rvp-table">
                <caption className="rvp-sr">{b.caption}</caption>
                <thead><tr>{b.cols.map((c, j) => <th key={j} scope="col">{c}</th>)}</tr></thead>
                <tbody>{b.rows.map((r, j) => <tr key={j}>{r.map((c, k) => <td key={k} data-l={b.cols[k] || undefined}><Cell v={c} /></td>)}</tr>)}</tbody>
              </table>
            </div>
          );
        }
      })}
    </>
  );
}

export const SampleBadge = () => <span className="badge warn" title="Made-up example data for demo accounts">Sample data</span>;
