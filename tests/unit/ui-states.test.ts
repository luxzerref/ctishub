import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { LoadingState } from "@/components/ui/loading-state";

describe("reusable UI states", () => {
  it("renders an accessible loading status without business data", () => {
    const markup = renderToStaticMarkup(createElement(LoadingState, { label: "Memuat daftar", lines: 2 }));

    expect(markup).toContain('role="status"');
    expect(markup).toContain('aria-busy="true"');
    expect(markup).toContain('aria-label="Memuat daftar"');
    expect(markup.match(/state-skeleton"/g)).toHaveLength(2);
  });

  it("renders a clear empty state and only the explicitly provided action", () => {
    const onClick = vi.fn();
    const markup = renderToStaticMarkup(
      createElement(EmptyState, {
        action: { label: "Atur filter", onClick },
        description: "Ubah filter untuk melihat hasil.",
        title: "Tidak ada hasil",
      }),
    );

    expect(markup).toContain('role="status"');
    expect(markup).toContain("Tidak ada hasil");
    expect(markup).toContain("Ubah filter untuk melihat hasil.");
    expect(markup).toContain("Atur filter");
    expect(onClick).not.toHaveBeenCalled();
  });

  it("announces errors and does not invent a retry action", () => {
    const markup = renderToStaticMarkup(
      createElement(ErrorState, { description: "Silakan coba kembali nanti." }),
    );

    expect(markup).toContain('role="alert"');
    expect(markup).toContain('aria-live="assertive"');
    expect(markup).toContain("Silakan coba kembali nanti.");
    expect(markup).not.toContain("<button");
  });
});
