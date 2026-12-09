import Link from "next/link";

import { getBreadcrumbItems } from "@/config/navigation";

export function Breadcrumbs({ pathname }: { pathname: string }) {
  const items = getBreadcrumbItems(pathname);
  // The current menu already has a page heading and active sidebar item.
  // A breadcrumb is useful only when there is a parent destination.
  if (items.length < 2) return null;

  return (
    <nav aria-label="Breadcrumb" className="breadcrumbs">
      <ol>
        {items.map((item, index) => (
          <li aria-current={item.current ? "page" : undefined} key={`${item.label}-${index}`}>
            {item.href ? <Link href={item.href}>{item.label}</Link> : <span>{item.label}</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}
