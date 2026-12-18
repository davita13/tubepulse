import type { Metadata } from "next";
import MyChannel from "@/components/tools/MyChannel";

export const metadata: Metadata = { title: "ჩემი არხი" };

export default function Page() {
  return <MyChannel />;
}
