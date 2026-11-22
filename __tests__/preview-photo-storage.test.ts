import { createHash } from "node:crypto"
import { afterEach, expect, it, vi } from "vitest"
import { createSafeRouteErrorDiagnostic } from "@/lib/http/safe-route-error"
import { getBlobStore } from "@/lib/viewing-assessment/storage/get-blob-store"

const env = {
  VERCEL_ENV: "preview",
  VIEWING_BLOB_STORE: "supabase-preview",
  VIEWING_PREVIEW_STORAGE_URL: "https://isolated-fixture.supabase.co",
  VIEWING_PREVIEW_STORAGE_KEY: "synthetic-test-key",
}
const bytes = new Uint8Array([255, 216, 255, 0])
const input = { kind: "evidence_frame" as const, mimeType: "image/jpeg", bytes, sha256: createHash("sha256").update(bytes).digest("hex") }

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

it("keeps the hosted adapter Preview-only with explicit isolated credentials", () => {
  expect(getBlobStore(env)).toBeTruthy()
  expect(getBlobStore({ ...env, VERCEL_ENV: "production" })).toBeNull()
  expect(getBlobStore({ ...env, VIEWING_PREVIEW_STORAGE_KEY: "" })).toBeNull()
  expect(getBlobStore({ ...env, VIEWING_PREVIEW_STORAGE_URL: "http://isolated-fixture.supabase.co" })).toBeNull()
  expect(getBlobStore({ ...env, VIEWING_BLOB_STORE: "local-fs" })).toBeNull()
})

it("uploads validated bytes without replacement, reads privately and deletes by the generated key", async () => {
  const fetchMock = vi.fn()
    .mockResolvedValueOnce(Response.json({ public: false }))
    .mockResolvedValueOnce(Response.json({}))
    .mockResolvedValueOnce(Response.json({ public: false }))
    .mockResolvedValueOnce(new Response(bytes))
    .mockResolvedValueOnce(Response.json([{}]))
  vi.stubGlobal("fetch", fetchMock)
  const store = getBlobStore(env)!
  const saved = await store.put(input)
  expect(saved).toMatchObject({ sha256: input.sha256, sizeBytes: bytes.length })
  await expect(store.get(saved.storageKey)).resolves.toEqual(bytes)
  await expect(store.delete(saved.storageKey)).resolves.toBe(true)
  expect(fetchMock.mock.calls[1]).toMatchObject([
    expect.stringContaining("/object/viewing-photos/blob_"),
    { method: "POST", redirect: "error", headers: { "x-upsert": "false" } },
  ])
  expect(fetchMock.mock.calls[3][0]).toContain("/object/authenticated/viewing-photos/")
  expect(fetchMock.mock.calls[4][1].body).toBe(JSON.stringify({ prefixes: [saved.storageKey] }))
})

it("refuses public buckets, invalid keys and damaged content", async () => {
  const fetchMock = vi.fn().mockResolvedValue(Response.json({ public: true }))
  vi.stubGlobal("fetch", fetchMock)
  const store = getBlobStore(env)!
  await expect(store.put({ ...input, sha256: "mismatch" })).rejects.toMatchObject({ code: "CHECKSUM_MISMATCH" })
  await expect(store.get("invalid")).rejects.toMatchObject({ code: "INVALID_KEY" })
  expect(fetchMock).not.toHaveBeenCalled()
  await expect(store.put(input)).rejects.toMatchObject({ code: "STORAGE_UNAVAILABLE" })
  expect(fetchMock).toHaveBeenCalledTimes(1)
})

it("keeps provider and database diagnostics out of hosted error details", () => {
  vi.stubEnv("VERCEL_ENV", "preview")
  const error = Object.assign(new Error("synthetic provider detail"), { name: "PrivateName", code: "PRIVATE_CODE" })
  expect(createSafeRouteErrorDiagnostic("viewing.photo", error)).toMatchObject({
    errorName: "Error",
    errorCode: null,
    errorMessage: "Route failed",
    routeName: "viewing.photo",
  })
})
