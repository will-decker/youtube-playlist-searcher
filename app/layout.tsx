import { Analytics } from "@vercel/analytics/next";
import "../styles/globals.css";

export const metadata = {
  title: "Your Library · VidList Pro",
  description: "Import, visually review, and organize your YouTube playlists.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@500;600;700&family=JetBrains+Mono:wght@400;500;600;700&family=Public+Sans:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="bg-[#111214] text-[#F5F7FA] font-sans antialiased">
        {children}
        <Analytics />
      </body>
    </html>
  );
}
