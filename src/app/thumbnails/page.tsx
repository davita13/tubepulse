import type { Metadata } from "next";
import Thumbnails from "@/components/tools/Thumbnails";

export const metadata: Metadata = { title: "თამბნეილები" };

export default function Page() {
  return <Thumbnails />;
}
