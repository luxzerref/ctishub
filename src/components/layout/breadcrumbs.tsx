import Link from "next/link";

import { getBreadcrumbItems } from "@/config/navigation";

export function Breadcrumbs({ pathname }: { pathname: string }) {
  const items = getBreadcrumbItems(pathname);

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
