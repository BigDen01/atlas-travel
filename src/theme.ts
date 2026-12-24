import { useLayoutEffect, useState } from "react";
import { colors, type Mode } from "./model";

type Preference = "system" | "light" | "dark";
const system = matchMedia("(prefers-color-scheme: dark)");
export function useTheme() {
  const [choice, setChoice] = useState<Preference>(() => {
    try {
      const saved = localStorage.getItem("atlas.theme");
      if (saved === "dark" || saved === "light") return saved;
    } catch {
      /* Storage may be disabled in a private tab. */
    }
    return "system";
  });
  const [night, setNight] = useState(system.matches);
  const dark = choice === "system" ? night : choice === "dark";
  useLayoutEffect(() => {
    const change = () => setNight(system.matches);
    system.addEventListener("change", change);
    return () => system.removeEventListener("change", change);
  }, []);
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", dark ? "#101e20" : "#124d40");
  }, [dark]);
  function choose(value: Preference) {
    setChoice(value);
    try {
      localStorage.setItem("atlas.theme", value);
    } catch {
      /* This tab still uses the selected theme. */
    }
  }
  return { choice, choose, dark };
}

export const nightColors: typeof colors = {
  Train: "#ff905c",
  Flight: "#78abff",
  Bus: "#da91ff",
  Car: "#ffcb60",
  Walk: "#9bdb72",
  Bicycle: "#51ddba",
  Metro: "#ff86af",
  Tram: "#aba2ff",
  Ferry: "#60d5ff",
  GPS: "#f4f7e1",
};
export function modeStyle(mode: Mode) {
  return {
    "--day-mode": colors[mode],
    "--night-mode": nightColors[mode],
  } as React.CSSProperties;
}
