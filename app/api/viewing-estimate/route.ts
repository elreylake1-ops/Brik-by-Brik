import { analyzeViewingImage, tokenMatches, validJpegDataUrl } from "@/lib/viewing-estimate/vision-server"

export const runtime = "nodejs"
export const maxDuration = 60

// Best-effort per-instance limit. Configure a shared gateway limit for production.
let windowStart = 0
let requests = 0

async function readLimitedBody(request: Request): Promise<string | null> {
  const reader = request.body?.getReader()
  if (!reader) return null
  const chunks: Uint8Array[] = []
  let size = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > 1_600_000) {
      await reader.cancel()
      return null
    }
    chunks.push(value)
  }
  return Buffer.concat(chunks).toString("utf8")
}

export async function POST(request: Request) {
  const token = process.env.BRIK_VIEWING_ACCESS_TOKEN
  const apiKey = process.env.OPENAI_API_KEY
  if (!token || !apiKey) return Response.json({ error: "Photo analysis is not configured." }, { status: 503 })
  const supplied = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? ""
  if (!tokenMatches(supplied, token)) return Response.json({ error: "Viewing access denied." }, { status: 401 })
  const origin = request.headers.get("origin")
  if (origin && origin !== new URL(request.url).origin) return Response.json({ error: "Origin denied." }, { status: 403 })
  let image: unknown
  try {
    const body = await readLimitedBody(request)
    if (!body) return Response.json({ error: "Image is too large or missing." }, { status: 413 })
    image = (JSON.parse(body) as { image?: unknown }).image
  } catch {
    return Response.json({ error: "Invalid request." }, { status: 400 })
  }
  if (!validJpegDataUrl(image)) return Response.json({ error: "A JPEG image is required." }, { status: 400 })
  const now = Date.now()
  if (now - windowStart >= 3_600_000) { windowStart = now; requests = 0 }
  if (requests >= 30) return Response.json({ error: "Viewing limit reached. Try later." }, { status: 429 })
  requests++
  try {
    const suggestion = await analyzeViewingImage(image, apiKey, process.env.BRIK_VISION_MODEL || "gpt-4.1-mini")
    return Response.json({ suggestion }, { headers: { "Cache-Control": "no-store" } })
  } catch {
    return Response.json({ error: "Photo analysis is unavailable. You can enter the scope manually." }, { status: 502 })
  }
}
