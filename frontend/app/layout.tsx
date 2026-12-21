import type { Metadata } from "next";
import { Nunito } from "next/font/google";
import "./globals.css";

// next/font downloads Nunito once, when the app is built, and serves it from
// our own server: no request to Google when someone opens the page (privacy),
// and no flash of a different font. globals.css uses it through --font-nunito.
const nunito = Nunito({ subsets: ["latin"], variable: "--font-nunito" });

// Shown in the browser tab and to search engines.
export const metadata: Metadata = {
  title: "RideAlong",
  description: "A remote cycling companion prototype for older adults.",
};

// The root layout wraps every page of the app. `children` is the current page.
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // Chrome on iPhone adds its own attribute to <html> before React starts, which
    // React reports as a mismatch. This hides that warning for <html> only.
    <html lang="en" className={nunito.variable} suppressHydrationWarning>
      <body className="min-h-screen bg-canvas text-ink antialiased">{children}</body>
    </html>
  );
}
