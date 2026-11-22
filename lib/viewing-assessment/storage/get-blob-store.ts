import path from "node:path"
import { BlobPolicyError, type PrivateBlobStore } from "./blob-store"
import { createLocalFsBlobStore } from "./local-fs-blob-store"
import { createSupabaseBlobStore } from "./supabase-blob-store"

// Preview photos use an explicitly configured isolated project and a private bucket.
// Local evidence uses a development filesystem store.

let testStore: PrivateBlobStore | null | undefined

/** Test seam. Refuses to run outside NODE_ENV=test. */
export function __setBlobStoreForTests(store: PrivateBlobStore | null | undefined): void {
  if (process.env.NODE_ENV !== "test") throw new Error("__setBlobStoreForTests is test-only")
  testStore = store
}

let cached: { key: string; store: PrivateBlobStore | null } | undefined

export function getBlobStore(env: Record<string, string | undefined> = process.env): PrivateBlobStore | null {
  if (testStore !== undefined) return testStore
  const mode = env.VIEWING_BLOB_STORE
  if (mode === "supabase-preview") {
    if (env.VERCEL_ENV !== "preview" || env.APP_ENV === "production") return null
    const origin = env.VIEWING_PREVIEW_STORAGE_URL?.trim().replace(/\/$/, "")
    const serviceKey = env.VIEWING_PREVIEW_STORAGE_KEY?.trim()
    if (!origin || !/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(origin) || !serviceKey) return null
    return createSupabaseBlobStore(origin, serviceKey)
  }
  if (mode !== "local-fs") return null
  if (env.NODE_ENV === "production" || env.VERCEL || env.VERCEL_ENV || env.NEXT_PUBLIC_VERCEL_ENV) return null
  const root = env.VIEWING_BLOB_ROOT?.trim() || path.join(process.cwd(), ".qa-local", "evidence")
  const key = `${mode}|${root}`
  if (cached?.key !== key) {
    try {
      cached = { key, store: createLocalFsBlobStore(root) }
    } catch (error) {
      if (error instanceof BlobPolicyError) return null
      throw error
    }
  }
  return cached.store
}
