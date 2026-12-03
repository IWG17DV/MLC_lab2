import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Лінійні системи · Лабораторна робота",
  description: "Порівняння чисельних методів розв’язування систем лінійних рівнянь",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="uk"><body>{children}</body></html>;
}
