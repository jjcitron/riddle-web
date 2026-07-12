import type { Metadata, Viewport } from "next";
import { Cinzel, Dancing_Script } from "next/font/google";
import "./globals.css";

const cinzel = Cinzel({
  variable: "--font-cinzel",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

const dancing = Dancing_Script({
  variable: "--font-dancing",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "The Diary — Tom Riddle",
  description:
    "Write with your pen. The page drinks your ink and answers in a flowing hand. Web diary for TCL NXTPAPER and stylus tablets.",
  applicationName: "The Diary",
  appleWebApp: {
    capable: true,
    title: "The Diary",
    statusBarStyle: "black-translucent",
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport: Viewport = {
  themeColor: "#120c08",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${cinzel.variable} ${dancing.variable} h-full`}>
      <body className="min-h-full antialiased">{children}</body>
    </html>
  );
}
