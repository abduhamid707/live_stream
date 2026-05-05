import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Live Chat MVP",
  description: "Live Chat Microservice",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased bg-[#080c14] text-white">
        {children}
      </body>
    </html>
  );
}
