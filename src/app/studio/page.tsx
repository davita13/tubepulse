import type { Metadata } from "next";
import Studio from "@/components/studio/Studio";

export const metadata: Metadata = { title: "ვიდეოს სტუდია" };

export default function Page() {
  return <Studio />;
}
