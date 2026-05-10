// app/layout.js
// ---------------------------------------------------------------------------
// The root layout wraps every page on the site. It sets the <html> language,
// the page title (shown in the browser tab), and pulls in the global CSS.
// We deliberately don't load any remote font here — the design uses
// Helvetica Neue, which is a system font and is set up in globals.css.
// ---------------------------------------------------------------------------

import "./globals.css";

export const metadata = {
  title: "BMW Group + QUT Design Academy — Ask BMW AI",
  description:
    "An AI guide to the BMW Group + QUT Design Academy. Ask anything about programs, internships, and how to get involved.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full">{children}</body>
    </html>
  );
}
