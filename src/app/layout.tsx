import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Lodha Machinery — Owner Admin Software",
  description:
    "Owner backend control center for Lodha Machinery: manage products, catalogs, extra options, customer bookings, and enquiries.",
  icons: {
    icon: "/images/lodha-logo.jpg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="font-sans antialiased selection:bg-[#0b6b3a] selection:text-white">
        {children}
      </body>
    </html>
  );
}
