import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Cyber-Deception 狼人杀",
  description: "Human-in-the-loop werewolf vs LLM",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
