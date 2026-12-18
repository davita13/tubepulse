import type { Metadata } from "next";
import Keywords from "@/components/tools/Keywords";

export const metadata: Metadata = { title: "საკვანძო სიტყვების კვლევა" };

export default function Page() {
  return <Keywords />;
}
