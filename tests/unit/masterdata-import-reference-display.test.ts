import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ImportAliasDetails, MasterDataStyleFields } from "@/components/admin/master-data-style-fields";

describe("User-facing Master Data import references", () => {
  it("shows only the configured alias, not the underlying technical code", () => {
    const html = renderToStaticMarkup(createElement(ImportAliasDetails, {
      name: "Teknologi Informasi dan Komunikasi", importAlias: "TIK",
    }));
    expect(html).toContain("<code>TIK</code>");
    expect(html).not.toContain("Kode teknis");
    expect(html).not.toContain("SKT006");
  });
  it("shows the human name when no alias has been configured", () => {
    const html = renderToStaticMarkup(createElement(ImportAliasDetails, {
      name: "Sektor Baru", importAlias: null,
    }));
    expect(html).toContain("<code>Sektor Baru</code>");
    expect(html).toContain("nama yang unik");
    expect(html).not.toContain("ID_");
  });
  it("keeps alias input editable with a generic placeholder", () => {
    const html = renderToStaticMarkup(createElement(MasterDataStyleFields, {
      name: "Pendidikan", alias: "", onAliasChange: () => {}, tone: "",
      onToneChange: () => {}, defaultTone: "neutral",
    }));
    expect(html).toContain('placeholder="Contoh: PDK"');
    expect(html).not.toContain("Kode teknis");
  });
  it("uses names in both management tables and sector-parent options", () => {
    const sector = readFileSync("src/components/admin/sector-management.tsx", "utf8");
    const reference = readFileSync("src/components/admin/reference-management.tsx", "utf8");
    expect(sector).toContain("<ImportAliasDetails name={sector.name}");
    expect(reference).toContain("<ImportAliasDetails name={row.label}");
    expect(reference).not.toContain("{sector.code} — {sector.name}");
    expect(sector).not.toContain("<ImportAliasDetails code=");
    expect(reference).not.toContain("<ImportAliasDetails code=");
  });
});
