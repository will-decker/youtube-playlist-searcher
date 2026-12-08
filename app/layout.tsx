import "../styles/globals.css";

export const metadata = {
  title: "Your Library · VidList Pro",
  description: "Import and review your YouTube playlists.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
