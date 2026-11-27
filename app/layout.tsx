/**
 * Root layout for the demo.
 *
 * Author: Arixeva Labs <hello@arixevalabs.com>
 */
import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "MockCard Next.js demo",
  description: "A deliberately broken Stripe webhook route, and how MockCard catches it.",
};

/**
 * The HTML shell.
 *
 * @param props.children - The page.
 * @returns The document.
 */
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", maxWidth: 720, margin: "48px auto", padding: "0 16px", lineHeight: 1.6 }}>
        {children}
      </body>
    </html>
  );
}
