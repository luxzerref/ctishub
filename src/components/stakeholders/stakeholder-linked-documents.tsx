import Link from "next/link";

import { Icon } from "@/components/ui/icon";
import { documentDetailHref } from "@/modules/documents/detail-links";
import type { StakeholderLinkedDocument } from "@/modules/documents/stakeholder-documents";

function date(value: string | null): string {
  return value ? new Date(value + "T12:00:00Z")
    .toLocaleDateString("id-ID", { timeZone: "Asia/Jakarta" }) : "—";
}

export function StakeholderLinkedDocuments({
  documents, ndaOnly = false,
}: {
  documents: StakeholderLinkedDocument[];
  ndaOnly?: boolean;
}) {
  return (
    <section className="panel stakeholder-linked-documents"
      aria-label={ndaOnly ? "Dokumen NDA terkait" : "Dokumen stakeholder terkait"}>
      <div className="panel-head"><div>
        <h2>{ndaOnly ? "Dokumen NDA/PKS Terkait" : "Dokumen Terkait"}</h2>
        <p>{ndaOnly
          ? "Dokumen dari Pusat Dokumen yang dihubungkan ke stakeholder ini. Hubungan file tidak otomatis mencatat status persetujuan NDA."
          : "Semua dokumen yang dihubungkan melalui metadata Pusat Dokumen. Tidak ada duplikasi file Nextcloud."}</p>
      </div></div>
      {documents.length ? (
        <div className="stakeholder-related-document-list">
          {documents.map(doc => (
            <article className="stakeholder-related-document-card" key={doc.id}>
              <div className="stakeholder-related-document-icon"><Icon name="file" /></div>
              <div className="stakeholder-related-document-info">
                <h3>{doc.title}</h3>
                <p>{doc.folder_label}</p>
                <dl>
                  <div><dt>Nomor</dt><dd>{doc.reference_number ?? "—"}</dd></div>
                  <div><dt>Tanggal</dt><dd>{date(doc.document_date)}</dd></div>
                  <div><dt>Klasifikasi</dt><dd>{doc.classification ?? "—"}</dd></div>
                </dl>
              </div>
              <Link className="action-button secondary stakeholder-related-document-open"
                href={documentDetailHref(doc.folder_key, doc.file_name, doc.id)}>
                <Icon name="eye" />Lihat
              </Link>
            </article>
          ))}
        </div>
      ) : <p className="stakeholder-empty-inline">
        {ndaOnly ? "Belum ada file NDA/PKS yang dihubungkan melalui Pusat Dokumen."
          : "Belum ada file yang dihubungkan ke stakeholder ini."}
      </p>}
    </section>
  );
}
