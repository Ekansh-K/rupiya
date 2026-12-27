import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

/**
 * Next.js 16 Proxy perimeter guard for `/api/*`:
 * - Immediately rejects explicit cross-site browser requests (`Sec-Fetch-Site: cross-site`)
 * - Prevents caching of sensitive financial/AI API responses
 */
export function proxy(request: NextRequest) {
  const fetchSite = request.headers.get("sec-fetch-site")?.toLowerCase();
  if (fetchSite === "cross-site") {
    return NextResponse.json(
      { error: "Cross-site API requests are not permitted." },
      {
        status: 403,
        headers: {
          "Cache-Control": "no-store, private",
          "X-Content-Type-Options": "nosniff",
        },
      }
    );
  }

  const response = NextResponse.next();
  response.headers.set("Cache-Control", "no-store, private");
  response.headers.set("X-Content-Type-Options", "nosniff");
  return response;
}

export const config = {
  matcher: ["/api/:path*"],
};
