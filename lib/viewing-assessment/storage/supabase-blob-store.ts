import { createHash } from "node:crypto"
import { assertObjectAllowed, BlobPolicyError, isValidStorageKey, newStorageKey, type PrivateBlobStore } from "./blob-store"

const bucket = "viewing-photos"
const unavailable = () => new BlobPolicyError("STORAGE_UNAVAILABLE", "Private photo storage is unavailable.")

export function createSupabaseBlobStore(origin: string, serviceKey: string): PrivateBlobStore {
  const root = `${origin}/storage/v1`
  async function send(path: string, options: RequestInit = {}) {
    try {
      return await fetch(root + path, {
        ...options,
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(15000),
        headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, ...options.headers },
      })
    } catch {
      throw unavailable()
    }
  }

  async function requirePrivateBucket() {
    const response = await send(`/bucket/${bucket}`)
    if (!response.ok) throw unavailable()
    const info = await response.json().catch(() => null)
    if (info?.public !== false) throw unavailable()
  }

  function objectKey(key: string) {
    if (!isValidStorageKey(key)) throw new BlobPolicyError("INVALID_KEY", "Invalid storage key.")
    return key
  }

  return {
    async put(input) {
      assertObjectAllowed(input)
      const sha256 = createHash("sha256").update(input.bytes).digest("hex")
      if (sha256 !== input.sha256) throw new BlobPolicyError("CHECKSUM_MISMATCH", "Checksum does not match the bytes.")
      await requirePrivateBucket()
      const storageKey = newStorageKey()
      const response = await send(`/object/${bucket}/${storageKey}`, {
        method: "POST",
        headers: { "Content-Type": input.mimeType, "x-upsert": "false" },
        body: Uint8Array.from(input.bytes),
      })
      if (!response.ok) throw unavailable()
      return { storageKey, sha256, sizeBytes: input.bytes.length }
    },

    async get(storageKey) {
      const key = objectKey(storageKey)
      await requirePrivateBucket()
      const response = await send(`/object/authenticated/${bucket}/${key}`)
      if (response.status === 404) return null
      if (!response.ok) throw unavailable()
      return new Uint8Array(await response.arrayBuffer())
    },

    async delete(storageKey) {
      const key = objectKey(storageKey)
      const response = await send(`/object/${bucket}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prefixes: [key] }),
      })
      if (response.status === 404) return false
      if (!response.ok) throw unavailable()
      const removed: unknown = await response.json().catch(() => null)
      if (!Array.isArray(removed)) throw unavailable()
      return removed.length > 0
    },
  }
}
