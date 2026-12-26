import { afterEach, describe, expect, it, vi } from "vitest"
import {
  __setVideoStorageServiceForTests,
  getVideoStorageService,
  InMemoryVideoStorageService,
  SupabaseRestVideoStorageService,
  VideoStorageUnavailableError,
} from "@/lib/viewing-assessment/video/video-storage-service"
import { serverError } from "@/lib/viewing-assessment/route-support"

const savedEnv = { ...process.env }

afterEach(() => {
  process.env = { ...savedEnv }
  __setVideoStorageServiceForTests(undefined)
  vi.restoreAllMocks()
})

function configure(env: Record<string, string | undefined>) {
  for (const key of ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "VIEWING_BLOB_STORE", "VERCEL", "VERCEL_ENV", "NEXT_PUBLIC_VERCEL_ENV", "APP_ENV", "CI"]) delete process.env[key]
  Object.assign(process.env, env)
}

describe("video evidence requires durable storage in hosted runtimes", () => {
  it.each([
    { NODE_ENV: "production" },
    { NODE_ENV: "development", VERCEL: "1" },
    { NODE_ENV: "test", VERCEL_ENV: "preview" },
    { NODE_ENV: "development", NEXT_PUBLIC_VERCEL_ENV: "preview" },
    { NODE_ENV: "development", APP_ENV: "production" },
    { NODE_ENV: "test", CI: "true" },
    { NODE_ENV: "production", VIEWING_BLOB_STORE: "local-fs" },
    { NODE_ENV: "production", NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co" },
    { NODE_ENV: "production", SUPABASE_SERVICE_ROLE_KEY: "placeholder" },
    { NODE_ENV: "production", NEXT_PUBLIC_SUPABASE_URL: " ", SUPABASE_SERVICE_ROLE_KEY: " " },
  ])("refuses a temporary fallback when configuration is incomplete: %j", (env) => {
    configure(env)
    expect(() => getVideoStorageService()).toThrow(VideoStorageUnavailableError)
  })

  it("retains the isolated test fallback", () => {
    configure({ NODE_ENV: "test" })
    expect(getVideoStorageService()).toBeInstanceOf(InMemoryVideoStorageService)
  })

  it("selects configured durable storage without issuing network requests", () => {
    configure({ NODE_ENV: "production", NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "placeholder" })
    const network = vi.spyOn(globalThis, "fetch")
    expect(getVideoStorageService()).toBeInstanceOf(SupabaseRestVideoStorageService)
    expect(network).not.toHaveBeenCalled()
  })

  it("returns a recoverable 503 without exposing storage configuration", async () => {
    const response = serverError("video-upload", new VideoStorageUnavailableError())
    expect(response.status).toBe(503)
    expect(await response.json()).toEqual({ success: false, error: "VIDEO_STORAGE_UNAVAILABLE", message: "Video upload is temporarily unavailable. Please try again later." })
  })
})
