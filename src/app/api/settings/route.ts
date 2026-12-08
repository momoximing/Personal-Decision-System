import { NextResponse } from "next/server";
import { getAppSettings, saveAppSettings } from "@/lib/db/sqlite";
import { withTenantDb } from "@/lib/db/with-tenant";
import { requireMaster } from "@/lib/guard";
import type { AppSettings } from "@/lib/types";

function redactSecretsForClient(settings: AppSettings) {
  return {
    settings: {
      ...settings,
      // Strictly never expose API keys to the client
      deepseekApiKey: "",
      claudeApiKey: "",
      geminiApiKey: "",
    },
    envConfigured: {
      deepseek: Boolean(
        process.env.DEEPSEEK_API_KEY?.trim() || settings.deepseekApiKey?.trim()
      ),
      claude: Boolean(
        process.env.ANTHROPIC_API_KEY?.trim() || settings.claudeApiKey?.trim()
      ),
      gemini: Boolean(
        process.env.GEMINI_API_KEY?.trim() || settings.geminiApiKey?.trim()
      ),
    },
  };
}

export async function GET() {
  try {
    const payload = await withTenantDb(async () =>
      redactSecretsForClient(getAppSettings())
    );
    return NextResponse.json(payload);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to load settings";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  const blocked = await requireMaster();
  if (blocked) return blocked;
  try {
    const body = (await req.json()) as AppSettings;
    const payload = await withTenantDb(async () => {
      const saved = saveAppSettings({
        ...body,
        // Ignore any client-sent empty key fields so server secrets stay intact
        deepseekApiKey: "",
        claudeApiKey: "",
        geminiApiKey: "",
      });
      return redactSecretsForClient(saved);
    });
    return NextResponse.json(payload);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to save settings";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
