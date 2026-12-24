"use client";
import { useEffect, useState } from "react";

const THEMES = [
  { id: "sand", label: "Sand and rose" },
  { id: "meadow", label: "Cream meadow" },
  { id: "midnight", label: "Midnight garden" },
];

export default function ThemePicker() {
  const [theme, setTheme] = useState("sand");

  // The page sets the theme before it appears; this just reads it.
  useEffect(() => { setTheme(document.documentElement.dataset.theme ?? "sand"); }, []);

  function choose(id: string) {
    setTheme(id);
    document.documentElement.dataset.theme = id;
    try { localStorage.setItem("evernote-theme", id); } catch { /* the theme still applies until you close the app */ }
  }

  return (
    <label className="theme-picker">
      Theme{" "}
      <select value={theme} onChange={(e) => choose(e.target.value)}>
        {THEMES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
      </select>
    </label>
  );
}