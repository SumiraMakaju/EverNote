import type { ReactNode } from "react";
import { APP_NAME } from "@evernote/core";
import LockGate from "./LockGate";
import "./globals.css";

export const metadata = { title: APP_NAME, description: "A private, local diary" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@600&family=DM+Sans:wght@400;600&family=Lora&display=swap" />
      </head>
      <body>
        <LockGate>{children}</LockGate>
      </body>
    </html>
  );
}