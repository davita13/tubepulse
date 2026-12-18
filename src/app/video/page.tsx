import type { Metadata } from "next";
import VideoTool from "@/components/tools/VideoTool";

export const metadata: Metadata = { title: "ვიდეოს აუდიტი" };

export default function Page() {
  return <VideoTool />;
}
