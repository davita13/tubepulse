import type { Metadata } from "next";
import GoogleTrends from "@/components/tools/GoogleTrends";

export const metadata: Metadata = { title: "Google Trends" };

export default function Page() {
  return <GoogleTrends />;
}
