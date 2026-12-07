import { NextResponse } from "next/server";
import { extractViewpointsFromBook } from "@/lib/mcp/book-extractor";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      bookId?: string;
      maxRules?: number;
    };
    if (!body.bookId) {
      return NextResponse.json(
        { error: "缺少 bookId 参数" },
        { status: 400 }
      );
    }

    const result = await extractViewpointsFromBook({
      bookId: body.bookId,
      maxRules: body.maxRules,
    });

    return NextResponse.json(result);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "观点提取失败";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
