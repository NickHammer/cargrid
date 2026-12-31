import type { Metadata } from "next";
import GameClient from "@/components/GameClient";

export const metadata: Metadata = { alternates: { canonical: "/" } };

export default function Home() {
  return <GameClient />;
}
