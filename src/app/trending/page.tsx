import type { Metadata } from "next";
import Trending from "@/components/tools/Trending";

export const metadata: Metadata = { title: "ტრენდები" };

export default function Page() {
  return <Trending />;
}
