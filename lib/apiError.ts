import { NextResponse } from "next/server";
import { SarvamError } from "./sarvam";

/**
 * Turns any thrown error into a JSON response the browser can show.
 * The message is safe to display: it never contains the API key.
 */
export function errorResponse(err: unknown): NextResponse {
  if (err instanceof SarvamError) {
    return NextResponse.json(
      { error: err.message, detail: err.detail, status: err.status },
      { status: err.status >= 400 && err.status < 600 ? err.status : 500 },
    );
  }
  const message = err instanceof Error ? err.message : "Something went wrong";
  console.error("API error:", message);
  return NextResponse.json({ error: message }, { status: 500 });
}
