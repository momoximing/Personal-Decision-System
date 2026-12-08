import { NextResponse } from "next/server";
import { ingestSingleBookChunks } from "@/lib/db/book-indexer";
import { withTenantDb } from "@/lib/db/with-tenant";
import { requireMaster } from "@/lib/guard";
import { recognizeBookTitleViaMcp } from "@/lib/mcp/book-extractor";

export async function POST(req: Request) {
  const blocked = await requireMaster();
  if (blocked) return blocked;
  try {
    let fileName = "uploaded.txt";
    let rawText = "";

    const contentType = req.headers.get("content-type") || "";
    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = formData.get("file");
      if (!(file instanceof File)) {
        return NextResponse.json(
          { error: "请上传有效的 .txt 文件" },
          { status: 400 }
        );
      }
      fileName = file.name || "uploaded.txt";
      rawText = await file.text();
    } else {
      const body = (await req.json()) as {
        fileName?: string;
        content?: string;
      };
      fileName = body.fileName || "uploaded.txt";
      rawText = body.content || "";
    }

    if (!fileName.toLowerCase().endsWith(".txt")) {
      return NextResponse.json(
        { error: "仅支持 .txt 纯文本书籍文件" },
        { status: 400 }
      );
    }

    if (rawText.trim().length < 20) {
      return NextResponse.json(
        { error: "文件内容过短，无法完成分块索引" },
        { status: 400 }
      );
    }

    const payload = await withTenantDb(async () => {
      const firstSnippet = rawText.slice(0, 700);
      const recognized = await recognizeBookTitleViaMcp(firstSnippet, fileName);

      const indexed = ingestSingleBookChunks({
        fileName,
        rawText,
        title: recognized.title,
      });

      return {
        bookId: indexed.bookId,
        title: indexed.title,
        chunkCount: indexed.chunkCount,
        titleSource: recognized.source,
      };
    });

    return NextResponse.json(payload);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "实时书籍解析失败";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
