"use client";

import { usePathname } from "next/navigation";
import LogoutButton from "./LogoutButton";
import HeaderMenuSlot from "../_components/HeaderMenuSlot";
import { useDrawer } from "../_components/useDrawer";
import RoleSwitcher from "./_portals/RoleSwitcher";
import "../join/join.css";
import "../login/login.css";
import "./dashboard.css";

export type NavItem = { href: string; label: string };

// Role portals (src/lib/portals/shell.ts) pass three more things; the Student's portal passes none of them and looks exactly as before:
//   website     "View website" in the header, and the brand links to the website (the landing page is never blocked);
//   portalName  the portal's name over the sidebar, a line above the shared items, and on phones the sidebar as a scrolling row;
//   switcher    the role switcher, for a person who holds more than one role;
//   counts      a number beside a sidebar item (My Contributions).
export default function DashboardShell({ userName, roleLabel, items, site, children, website, portalName, switcher, counts }: {
  userName: string; roleLabel: string; items: NavItem[]; site?: string; children: React.ReactNode;
  website?: string; portalName?: string; switcher?: { roles: Array<{ code: string; label: string }>; active: string }; counts?: Record<string, number>;
}) {
  const pathname = usePathname();
  // Below 1024px the navigation is an off-canvas drawer, the same pattern as the admin portal (src/app/_components/useDrawer.ts):
  // Close button, backdrop, Escape (the focus goes back to Menu), a focus trap, the rest of the page inert while it is open.
  const { open, setOpen, close, panel, toggle } = useDrawer(pathname);

  const isActive = (href: string) => (href === "/dashboard" ? pathname === "/dashboard" : pathname === href || pathname?.startsWith(href + "/"));

  return (
    <div className={`rv dshell${open ? " open" : ""}${portalName ? " rvp-shell" : ""}`}>
      <a className="skip" href="#main">Skip to main content</a>
      <header className="dtop" inert={open || undefined}>
        {website ? <a className="brand rvp-brand" href={website} title="View website">RoboValley Community<small>{roleLabel}</small></a>
          : <div className="brand">RoboValley Community<small>{roleLabel}</small></div>}
        <div className="dtop-right">
          {switcher && <RoleSwitcher roles={switcher.roles} active={switcher.active} />}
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
          </nav>
          <div className="dside-foot"><LogoutButton /></div>
        </aside>
        {open && <button type="button" className="dscrim" aria-hidden="true" tabIndex={-1} onClick={close} />}
        <main id="main" className="dmain" tabIndex={-1} inert={open || undefined}>{children}</main>
      </div>
    </div>
  );
}
