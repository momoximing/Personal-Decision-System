import { NextResponse } from "next/server";
import { getAppSettings, saveAppSettings } from "@/lib/db/sqlite";
import type { AppSettings } from "@/lib/types";

export async function GET() {
  try {
    const settings = getAppSettings();
    return NextResponse.json({ settings });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to load settings";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  try {
    const body = (await req.json()) as AppSettings;
    const saved = saveAppSettings(body);
    return NextResponse.json({ settings: saved });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to save settings";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
