import type {
  AnchorHTMLAttributes, ButtonHTMLAttributes, ComponentProps, ReactNode,
} from "react";
import Link from "next/link";

import { Icon, type IconName } from "@/components/ui/icon";

/** Explicit intent, independent of the user's sidebar/menu accent choice. */
export type CtisActionIntent = "save" | "view" | "edit" | "import" | "archive" | "danger" | "neutral";

type CommonActionProps = {
  intent?: CtisActionIntent;
  icon?: IconName;
  children: ReactNode;
  className?: string;
};

function actionClass(intent: CtisActionIntent, extra?: string) {
  return ["action-button", "ctis-action", `ctis-action--${intent}`, extra]
    .filter(Boolean).join(" ");
}

export function CtisButton({
  intent = "neutral", icon, children, className, busy = false, disabled,
  type = "button", ...rest
}: CommonActionProps & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "color"> & {
  busy?: boolean;
}) {
  return (
    <button {...rest}
      aria-busy={busy || undefined}
      className={actionClass(intent, className)}
      disabled={disabled || busy}
      type={type}
    >
      {busy ? <Icon className="ui-icon ctis-action-spinner" name="refresh-cw" />
        : icon ? <Icon name={icon} /> : null}
      <span>{children}</span>
    </button>
  );
}

/** Icon-only row action: the accessible name, tooltip and safe button
 * semantics are mandatory. Use the same intent palette as full buttons. */
export function CtisIconButton({
  label, tooltip, icon, intent = "neutral", className, ...rest
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "color" | "children" | "aria-label" | "title"> & {
  label: string; tooltip?: string; icon: IconName; intent?: CtisActionIntent; busy?: boolean;
}) {
  return (
    <CtisButton {...rest} intent={intent} icon={icon} aria-label={label} title={tooltip ?? label}
      className={["ctis-icon-action", className].filter(Boolean).join(" ")}>
      {label}
    </CtisButton>
  );
}

/** Native anchor keeps download links and the existing browser behavior. */
export function CtisActionLink({
  intent = "view", icon, children, className, ...rest
}: CommonActionProps & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "color">) {
  return (
    <a {...rest} className={actionClass(intent, className)}>
      {icon ? <Icon name={icon} /> : null}
      <span>{children}</span>
    </a>
  );
}

/** Navigation uses Next Link; file downloads continue to use native anchors. */
export function CtisNavLink({
  intent = "view", icon, children, className, ...rest
}: CommonActionProps & Omit<ComponentProps<typeof Link>, "color" | "children" | "className">) {
  return <Link {...rest} className={actionClass(intent, className)}>
    {icon ? <Icon name={icon} /> : null}<span>{children}</span>
  </Link>;
}

export function CtisIconLink({
  label, tooltip, icon, intent = "view", className, ...rest
}: Omit<ComponentProps<typeof Link>, "color" | "children" | "aria-label" | "title" | "className"> & {
  label: string; tooltip?: string; icon: IconName; intent?: CtisActionIntent; className?: string;
}) {
  return <CtisNavLink {...rest} intent={intent} icon={icon} aria-label={label} title={tooltip ?? label}
    className={["ctis-icon-action", className].filter(Boolean).join(" ")}>{label}</CtisNavLink>;
}

/** Shared form section heading used without changing FormData field names. */
export function CtisFormSection({
  title, description, icon = "file",
}: { title: string; description?: string; icon?: IconName }) {
  return (
    <div className="ctis-form-section">
      <span aria-hidden="true" className="ctis-form-section-icon">
        <Icon name={icon} />
      </span>
      <div>
        <strong>{title}</strong>
        {description ? <small>{description}</small> : null}
      </div>
    </div>
  );
}
