import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { headers } from "next/headers";
import "./globals.css";
import "./cinematic.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export async function generateMetadata(): Promise<Metadata> {
  const requestHeaders = await headers();
  const host = requestHeaders.get("host") ?? "localhost:3000";
  const protocol = host.startsWith("localhost") ? "http" : "https";
  const origin = `${protocol}://${host}`;

  return {
    title: "AIGC制作进度台｜智能动画制作进度",
    description: "智能动画项目制作进度与交付状态可视化面板",
    icons: {
      icon: "/favicon.svg",
      shortcut: "/favicon.svg",
    },
    openGraph: {
      title: "AIGC制作进度台｜智能动画制作进度",
      description: "剧本、资产、制作、交付，一屏掌握多个项目进度。",
      images: [{ url: `${origin}/og.png`, width: 1536, height: 909 }],
    },
    twitter: {
      card: "summary_large_image",
      title: "AIGC制作进度台｜智能动画制作进度",
      description: "剧本、资产、制作、交付，一屏掌握多个项目进度。",
      images: [`${origin}/og.png`],
    },
  };
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body className={`${geistSans.variable} ${geistMono.variable}`}>
        {children}
      </body>
    </html>
  );
}
