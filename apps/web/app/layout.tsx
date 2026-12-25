import type { ReactNode } from "react";
import { APP_NAME } from "@evernote/core";
import LockGate from "./LockGate";
import Sprig from "./Sprig";
import Backdrop from "./Backdrop";
import ThemePicker from "./ThemePicker";
import "./globals.css";

export const metadata = { title: APP_NAME, description: "A private, local diary" };

// Runs before the page appears, so the chosen theme never flashes.
const applyTheme = `(function(){try{var t=localStorage.getItem("evernote-theme");if(!t){t=matchMedia("(prefers-color-scheme: dark)").matches?"midnight":"sand"}document.documentElement.dataset.theme=t}catch(e){document.documentElement.dataset.theme="sand"}})()`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: applyTheme }} />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@600&family=DM+Sans:wght@400;600&family=Lora&display=swap" />
      </head>
      <body>
        <Backdrop />
        <div className="decor" aria-hidden="true">
          <Sprig className="d1" />
          <Sprig className="d2" mirror />
          <Sprig className="d3" />
        </div>
        <LockGate>{children}</LockGate>
        <ThemePicker />
      </body>
    </html>
  );
}