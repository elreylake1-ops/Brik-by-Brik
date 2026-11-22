"use client"

import { useState, type FormEvent } from "react"
import { MAX_FRAME_BYTES } from "@/lib/viewing-assessment/capture-limits"
import { uploadClipFrames, uploadFramesById, type FrameToUpload, type UploadDeps } from "@/lib/viewing-assessment/capture/upload-frames"

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", Uint8Array.from(bytes))
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("")
}

async function toEvidenceJpeg(file: File): Promise<Uint8Array> {
  const image = await createImageBitmap(file)
  try {
    const scale = Math.min(1, 1600 / Math.max(image.width, image.height))
    const canvas = document.createElement("canvas")
    canvas.width = Math.max(1, Math.round(image.width * scale))
    canvas.height = Math.max(1, Math.round(image.height * scale))
    const context = canvas.getContext("2d")
    if (!context) throw new Error("Image editing is unavailable")
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    const jpeg = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.8))
    if (!jpeg || jpeg.size > MAX_FRAME_BYTES) throw new Error("Image exceeds the evidence limit")
    return new Uint8Array(await jpeg.arrayBuffer())
  } finally {
    image.close()
  }
}

export default function PhotoCapture({ baseUrl, fetchImpl, headers, onSaved }: Pick<UploadDeps, "baseUrl" | "fetchImpl" | "headers"> & { onSaved: () => void }) {
  const [room, setRoom] = useState("")
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState("")
  const [pending, setPending] = useState<{ id: string; frame: FrameToUpload } | null>(null)

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const file = new FormData(form).get("photo")
    if (!pending && (!(file instanceof File) || !file.size || !room.trim())) return
    if (!crypto.subtle) return setMessage("Open this viewing over HTTPS to save a photo.")
    setBusy(true)
    setMessage("")
    const deps = { baseUrl, fetchImpl, headers, sha256Hex }
    try {
      if (pending) {
        const [result] = await uploadFramesById([pending.id], [pending.frame], deps)
        if (!result.ok) return setMessage(result.message)
      } else if (file instanceof File) {
        const bytes = await toEvidenceJpeg(file)
        const frame = { timestampSeconds: 0, room: room.trim(), bytes }
        const outcome = await uploadClipFrames(
          { filename: "viewing-photo.jpg", mimeType: "image/jpeg", sizeBytes: bytes.length, durationSeconds: 0 },
          [frame],
          deps
        )
        if (outcome.status === "registration_failed") return setMessage(outcome.message)
        if (outcome.status === "partial") {
          setPending({ id: outcome.evidenceIds[0], frame })
          return setMessage("Photo registered. Retry to finish uploading the image.")
        }
      }
      form.reset()
      setPending(null)
      setMessage("Photo saved to this assessment.")
      onSaved()
    } catch {
      setMessage("This photo could not be saved. Check that the image opens and the connection is secure, then retry.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={save} className="space-y-2 rounded-xl border border-slate-200 bg-white p-4">
      <h3 className="font-semibold">Room photo</h3>
      <fieldset disabled={busy || !!pending} className="flex flex-wrap gap-3">
        <label className="text-sm">
          Room
          <input required maxLength={100} value={room} onChange={(event) => setRoom(event.target.value)} className="block rounded border px-2 py-1" />
        </label>
        <label className="min-w-0 text-sm">
          Take a photo
          <input name="photo" required type="file" accept="image/*" capture="environment" className="block max-w-full" />
        </label>
      </fieldset>
      <button disabled={busy} className="rounded bg-slate-900 px-3 py-2 text-sm text-white disabled:opacity-50">
        {busy ? "Saving…" : pending ? "Retry photo upload" : "Save photo"}
      </button>
      <p role="status" className="text-sm">{message}</p>
    </form>
  )
}
