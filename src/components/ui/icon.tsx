import type { SVGProps } from "react";

export type IconName =
  | "activity"
  | "archive"
  | "x"
  | "arrow-left"
  | "arrow-right"
  | "bell"
  | "ban"
  | "building"
  | "chart"
  | "chevron-down"
  | "chevron-right"
  | "check-circle"
  | "download"
  | "clock"
  | "ellipsis"
  | "heart-pulse"
  | "landmark"
  | "monitor"
  | "moon"
  | "sun"
  | "refresh-cw"
  | "star"
  | "train"
  | "wheat"
  | "file"
  | "factory"
  | "globe"
  | "graduation-cap"
  | "eye"
  | "grid"
  | "house"
  | "layers"
  | "log-out"
  | "lock"
  | "menu"
  | "pencil"
  | "plus"
  | "search"
  | "settings"
  | "shield"
  | "target"
  | "trash"
  | "upload"
  | "users"
  | "zap";

const paths: Record<IconName, string> = {
  activity: "M3 12h3l2-7 4 14 2-7h7",
  archive: "M3 3h18v4H3zM5 7v14h14V7M10 11h4",
  x: "M6 6l12 12M18 6 6 18",
  "arrow-left": "M19 12H5m6-6-6 6 6 6",
  "arrow-right": "M5 12h14m-5-5 5 5-5 5",
  ban: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20ZM5 5l14 14",
  bell: "M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4",
  building: "M4 21V4a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v17M2 21h20M9 21v-6h6v6M8 7h.01M12 7h.01M16 7h.01M8 11h.01M12 11h.01M16 11h.01",
  chart: "M4 19V5m0 14h16M8 16v-4m4 4V8m4 8v-6m4 6V5",
  "chevron-down": "m6 9 6 6 6-6",
  "chevron-right": "m9 18 6-6-6-6",
  "check-circle": "M20 6 9 17l-5-5M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20",
  clock: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Zm0-16v6l4 2",
  download: "M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4",
  ellipsis: "M5 12h.01M12 12h.01M19 12h.01",
  "heart-pulse": "M20.8 4.6a5.5 5.5 0 0 0-7.8 0l-1 1-1-1a5.5 5.5 0 0 0-7.8 7.8L12 22l9.6-9.6a5.5 5.5 0 0 0-.8-7.8ZM3 12h5l2-3 3 6 2-3h6",
  landmark: "M3 10h18M5 10v9m5-9v9m4-9v9m5-9v9M2 21h20M12 2l10 6H2z",
  monitor: "M3 4h18v13H3zM8 21h8m-4-4v4",
  moon: "M20.5 14.5A8.8 8.8 0 0 1 9.5 3.5 9 9 0 1 0 20.5 14.5Z",
  sun: "M12 3V1m0 22v-2M4.2 4.2 2.8 2.8m18.4 18.4-1.4-1.4M3 12H1m22 0h-2M4.2 19.8l-1.4 1.4M21.2 2.8l-1.4 1.4M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10Z",
  "refresh-cw": "M20 11a8 8 0 0 0-14.6-4.5L3 9m0-5v5h5m-4 4a8 8 0 0 0 14.6 4.5L21 15m0 5v-5h-5",
  star: "m12 2 3.1 6.3L22 9.3l-5 4.9 1.2 6.9-6.2-3.3-6.2 3.3L7 14.2 2 9.3l6.9-1z",
  train: "M5 16V6a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v10a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3Zm0-5h14M8 7h8M8 22l2-3m6 0 2 3M9 15h.01M15 15h.01",
  wheat: "M12 22V3m0 7-4-4m4 8-5-4m5 8-6-4m6-4 4-4m-4 8 5-4m-5 8 6-4",
  file: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zm0 0v6h6M8 13h8m-8 4h8",
  factory: "M3 21V11l6 4v-4l6 4V7h6v14H3ZM15 7V3h4v4M7 19v-2m5 2v-2m5 2v-2",
  globe: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20ZM2 12h20M12 2c-4 5-4 15 0 20m0-20c4 5 4 15 0 20M4 7h16M4 17h16",
  "graduation-cap": "m2 9 10-5 10 5-10 5L2 9Zm4 3v5c3.5 3 8.5 3 12 0v-5m4-3v7",
  eye: "M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Zm10 3.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z",
  grid: "M4 4h6v6H4zm10 0h6v6h-6zM4 14h6v6H4zm10 0h6v6h-6z",
  house: "m3 11 9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  layers: "m12 3 9 5-9 5-9-5zm-9 9 9 5 9-5m-18 4 9 5 9-5",
  "log-out": "M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4m7 14 5-5-5-5m5 5H9",
  lock: "M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4m-4 4v2",
  menu: "M4 6h16M4 12h16M4 18h16",
  pencil: "m16 4 4 4-11 11-5 1 1-5L16 4Zm-11 16h14",
  plus: "M12 5v14M5 12h14",
  search: "m21 21-4.35-4.35M10.5 18a7.5 7.5 0 1 1 0-15 7.5 7.5 0 0 1 0 15Z",
  settings: "M12 15.25A3.25 3.25 0 1 0 12 8.75a3.25 3.25 0 0 0 0 6.5ZM19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06-2.1 2.1-.06-.06a1.7 1.7 0 0 0-1.88-.34 1.7 1.7 0 0 0-1.03 1.56v.08h-3v-.08a1.7 1.7 0 0 0-1.03-1.56 1.7 1.7 0 0 0-1.88.34l-.06.06-2.1-2.1.06-.06A1.7 1.7 0 0 0 7.06 15 1.7 1.7 0 0 0 5.5 13.97h-.08v-3h.08A1.7 1.7 0 0 0 7.06 9.94a1.7 1.7 0 0 0-.34-1.88l-.06-.06 2.1-2.1.06.06a1.7 1.7 0 0 0 1.88.34 1.7 1.7 0 0 0 1.03-1.56v-.08h3v.08a1.7 1.7 0 0 0 1.03 1.56 1.7 1.7 0 0 0 1.88-.34l.06-.06 2.1 2.1-.06.06a1.7 1.7 0 0 0-.34 1.88 1.7 1.7 0 0 0 1.56 1.03h.08v3h-.08A1.7 1.7 0 0 0 19.4 15Z",
  shield: "M12 3 4.5 6v5c0 4.7 3.1 8.8 7.5 10 4.4-1.2 7.5-5.3 7.5-10V6zM9 12l2 2 4-4",
  target: "M12 3v3m0 12v3M3 12h3m12 0h3M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm0-4a8 8 0 1 0 0 16 8 8 0 0 0 0-16Z",
  trash: "M3 6h18m-2 0-1 14H6L5 6m4 0V4h6v2m-6 4v7m6-7v7",
  upload: "M12 16V3m-5 5 5-5 5 5M4 16v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4",
  users: "M16 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2m6-10a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm11 10v-2a4 4 0 0 0-3-3.87m-2-12a4 4 0 0 1 0 7.75",
  zap: "m13 2-9 12h7l-1 8 9-12h-7z",
};

export function Icon({ name, ...props }: { name: IconName } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      aria-hidden="true"
      className="ui-icon"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.8"
      viewBox="0 0 24 24"
      {...props}
    >
      <path d={paths[name]} />
    </svg>
  );
}
