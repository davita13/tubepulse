import type { Metadata } from "next";
import "./globals.css";
import Header from "@/components/Header";
import Footer from "@/components/Footer";

export const metadata: Metadata = {
  title: { default: "DG Creator Analytics — YouTube ანალიტიკა ქართულად", template: "%s · DG Creator Analytics" },
  description: "საკვანძო სიტყვების კვლევა, არხისა და ვიდეოს ანალიზი, სათაურების ლაბორატორია და ნიშის ვალიდატორი — DG Creator-ის მეთოდოლოგიით.",
  icons: { icon: "/brand/favicon.png" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ka" className="h-full">
      <body className="min-h-full flex flex-col">
        <Header />
        <main className="flex-1">{children}</main>
        <Footer />
      </body>
    </html>
  );
}
