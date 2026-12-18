import type { Metadata } from "next";
import ChannelTool from "@/components/tools/ChannelTool";

export const metadata: Metadata = { title: "არხის ანალიზი" };

export default function Page() {
  return <ChannelTool />;
}
