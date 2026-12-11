import type { Metadata } from "next";
import "./globals.css";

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
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen bg-white text-gray-900 antialiased">{children}</body>
    </html>
  );
}
