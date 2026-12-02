"use client";

import { usePathname } from "next/navigation";
import LogoutButton from "./LogoutButton";
import HeaderMenuSlot from "../_components/HeaderMenuSlot";
import { useDrawer } from "../_components/useDrawer";
import "../join/join.css";
import "../login/login.css";
import "./dashboard.css";

export type NavItem = { href: string; label: string };

// Role portals (src/lib/portals/shell.ts) pass four more things; a role without the portal's pieces passes none and looks as before:
//   website     "View website" in the header, and the brand links to the website (the landing page is never blocked);
//   portalName  the portal's name over the sidebar and a line above the shared items;
//   counts      a number beside a sidebar item (My Contributions);
//   row         phones and tablets: the sidebar as a row that scrolls sideways under the header, instead of behind Menu (the new
//               portals). Without it (the Parent) main's Menu and drawer stay exactly as they are; on phones the header has no room
//               for "View website" beside Menu, so it is in the drawer there.
export default function DashboardShell({ userName, roleLabel, items, site, children, website, portalName, counts, row }: {
  userName: string; roleLabel: string; items: NavItem[]; site?: string; children: React.ReactNode;
  website?: string; portalName?: string; counts?: Record<string, number>; row?: boolean;
}) {
  const pathname = usePathname();
  // Below 1024px the navigation is an off-canvas drawer, the same pattern as the admin portal (src/app/_components/useDrawer.ts):
  // Close button, backdrop, Escape (the focus goes back to Menu), a focus trap, the rest of the page inert while it is open.
  const { open, setOpen, close, panel, toggle } = useDrawer(pathname);

  const isActive = (href: string) => (href === "/dashboard" ? pathname === "/dashboard" : pathname === href || pathname?.startsWith(href + "/"));

  return (
    <div className={`rv dshell${open ? " open" : ""}${row ? " rvp-row" : ""}`}>
      <a className="skip" href="#main">Skip to main content</a>
      <header className="dtop" inert={open || undefined}>
        {website ? <a className="brand rvp-brand" href={website} title="View website">RoboValley Community<small>{roleLabel}</small></a>
          : <div className="brand">RoboValley Community<small>{roleLabel}</small></div>}
        <div className="dtop-right">
          {website && <a className="btn rvp-site" href={website}>View website</a>}
          <span className="who" title={userName}>{userName}</span>
          <HeaderMenuSlot site={site} />
          <button ref={toggle} type="button" className="btn menu" aria-expanded={open} aria-controls="dash-nav" onClick={() => setOpen((o) => !o)}>
            <span aria-hidden="true">☰ </span>Menu<span className="sr"> navigation</span>
          </button>
        </div>
      </header>

      <div className="dbody">
        <aside className={`dside${open ? " open" : ""}`} ref={panel}>
          <div className="dside-head"><span className="brand">RoboValley</span><button type="button" className="dclose" aria-label="Close menu" onClick={close}>✕</button></div>
          <nav id="dash-nav" aria-label="Dashboard">
            {portalName && <p className="rvp-portal">{portalName}</p>}
            <ul>
              {items.map((it) => (
                <li key={it.href} className={portalName && it.href === "/dashboard/sectors" ? "rvp-sep" : undefined}>
                  <a href={it.href} className={isActive(it.href) ? "active" : undefined} aria-current={isActive(it.href) ? "page" : undefined} onClick={() => setOpen(false)}>{it.label}{counts?.[it.href] !== undefined && <span className="rvp-cnt"><span className="rvp-sr">(</span>{counts[it.href]}<span className="rvp-sr"> {counts[it.href] === 1 ? "item" : "items"})</span></span>}</a>
                </li>
              ))}
            </ul>
            {website && !row && <p className="rvp-site-d"><a href={website}>View website</a></p>}
          </nav>
          <div className="dside-foot"><LogoutButton /></div>
        </aside>
        {open && <button type="button" className="dscrim" aria-hidden="true" tabIndex={-1} onClick={close} />}
        <main id="main" className="dmain" tabIndex={-1} inert={open || undefined}>{children}</main>
      </div>
    </div>
  );
}
