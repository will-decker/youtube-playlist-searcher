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
      <body className="bg-[#111214] text-[#F5F7FA] font-sans antialiased">
        {children}
        <Analytics />
      </body>
    </html>
  );
}
