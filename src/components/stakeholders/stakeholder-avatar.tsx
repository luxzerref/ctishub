"use client";

import { useEffect, useState } from "react";
import Image from "next/image";

const defaultLogo = "/assets/stakeholder-default.svg";

/** Default visual identity until a verified organization logo is uploaded. */
export function StakeholderAvatar({
  name,
  large = false,
  logoUrl = null,
}: {
  name: string;
  large?: boolean;
  logoUrl?: string | null;
}) {
  const [imageFailed, setImageFailed] = useState(false);
  useEffect(() => setImageFailed(false), [logoUrl]);
  const size = large ? 64 : 38;
  return (
    <span
      aria-hidden="true"
      className={large ? "stakeholder-avatar stakeholder-avatar-large" : "stakeholder-avatar"}
      title={logoUrl ? `Logo ${name}` : "Gambar default instansi"}
    >
      <Image
        alt=""
        height={size}
        onError={() => setImageFailed(true)}
        src={logoUrl && !imageFailed ? logoUrl : defaultLogo}
        unoptimized
        width={size}
      />
    </span>
  );
}
