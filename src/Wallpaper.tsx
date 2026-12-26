import { useEffect, useState } from "react";
import { api } from "./store";
import type { Prefs } from "./model";
export function Wallpaper({ p, preview }: { p: Prefs; preview?: string }) {
  const [source, show] = useState("");
  useEffect(() => {
    let active = true;
    if (p.wallpaper && !preview)
      void api<string>("background")
        .then((data) => {
          if (active) show(data || "");
        })
        .catch(() => {
          if (active) show("");
        });
    else show("");
    return () => {
      active = false;
    };
  }, [p.wallpaper, preview]);
  const image = preview || source;
  return p.wallpaper && image ? (
    <img
      alt=""
      aria-hidden="true"
      className="wallpaper"
      src={"data:image/jpeg;base64," + image}
      style={{
        objectFit:
          p.fit === "center"
            ? "none"
            : p.fit === "contain"
              ? "contain"
              : "cover",
        opacity: (p.wallpaperOpacity ?? 75) / 100,
        filter:
          "brightness(" +
          (p.brightness ?? 100) +
          "%) blur(" +
          (p.soften ?? 0) +
          "px)",
      }}
    />
  ) : null;
}
