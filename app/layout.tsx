import { Analytics } from "@vercel/analytics/next";
import { fontVariables } from "@/lib/fonts";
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
    <html lang="en" className={`dark ${fontVariables}`}>
      <head>
        <script
          data-harbor-site="nd73q54k953pe6vfm10h1jyq758kwdra"
          src="https://outgoing-oyster-428.convex.site/api/harbor-seo.js?siteId=nd73q54k953pe6vfm10h1jyq758kwdra"
          async
        />
      </head>
      <body className="bg-suite-canvas text-ink-primary font-sans antialiased">
        {children}
        <Analytics />
      </body>
    </html>
  );
}
