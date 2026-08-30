import type { Metadata } from "next";
import { headers } from "next/headers";
import { Afacad, Space_Grotesk } from "next/font/google";
import "./globals.css";
import "./hey.css";
import "./sender-planner.css";

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-space-grotesk",
  display: "swap",
});

const afacad = Afacad({
  subsets: ["latin"],
  variable: "--font-afacad",
  display: "swap",
});

export async function generateMetadata(): Promise<Metadata> {
  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host") ?? "localhost:3000";
  const protocol = requestHeaders.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const imageUrl = `${protocol}://${host}/og.png`;

  return {
    title: "Hey :) — Say it without saying it.",
    description: "Send a gesture with a text, emoji, or voice message.",
    openGraph: {
      title: "Hey :)",
      description: "Say it without saying it.",
      images: [{url: imageUrl, width: 1536, height: 1024, alt: "Hey :) — send a gesture, emoji, text, or voice note"}],
    },
    twitter: {
      card: "summary_large_image",
      title: "Hey :)",
      description: "Say it without saying it.",
      images: [imageUrl],
    },
  };
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${spaceGrotesk.variable} ${afacad.variable}`}>
        {children}
        <a className="hey-privacy-link" href="/privacy">Privacy</a>
      </body>
    </html>
  );
}
