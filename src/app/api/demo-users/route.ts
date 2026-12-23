import { NextResponse } from "next/server";
import { defaultBureau } from "@/lib/bureau";

export async function GET() {
  return NextResponse.json(defaultBureau.getDemoUsers());
}
