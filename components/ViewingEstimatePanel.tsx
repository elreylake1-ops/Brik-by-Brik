"use client"

import { useState, type ChangeEvent } from "react"
import { MeasureDistanceButton } from "@/components/MeasureDistanceButton"
import { ROOM_ACTIONS, ROOM_KINDS, type RoomAction, type RoomKind, type ViewingRoom } from "@/types/viewing-estimate"
import type { RefurbScopeInput } from "@/types/scope"
import { parseRoomScan } from "@/lib/viewing-estimate/scan-import"

const actionLabels: Record<RoomAction, string> = {
  decorate: "Decorate walls and ceiling",
  flooring: "Replace flooring",
  replace: "Replace kitchen or bathroom",
  allowance: "Additional works allowance",
}
const blankRoom = (): ViewingRoom => ({
  id: "", label: "", kind: "bedroom", areaSqm: 0, actions: [], allowanceGbp: 0, notes: "",
})

async function imageAsJpeg(file: File): Promise<string> {
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const scale = Math.min(1, 1280 / Math.max(image.naturalWidth, image.naturalHeight))
    const canvas = document.createElement("canvas")
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
    const context = canvas.getContext("2d")
    if (!context) throw new Error("Image processing unavailable")
    context.fillStyle = "white"
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    const jpeg = canvas.toDataURL("image/jpeg", 0.75)
    if (jpeg.length > 1_500_000) throw new Error("Image too large")
    return jpeg
  } finally {
    URL.revokeObjectURL(url)
  }
}

export function ViewingEstimatePanel({ scope, onApply }: {
  scope: RefurbScopeInput
  onApply: (rooms: ViewingRoom[], majorWorks: RefurbScopeInput["majorWorks"]) => void
}) {
  const [rooms, setRooms] = useState<ViewingRoom[]>(scope.viewingRooms ?? [])
  const [room, setRoom] = useState<ViewingRoom>(blankRoom)
  const [major, setMajor] = useState(scope.majorWorks)
  const [length, setLength] = useState(0)
  const [width, setWidth] = useState(0)
  const [arUsed, setArUsed] = useState(false)
  const [photo, setPhoto] = useState("")
  const [token, setToken] = useState("")
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState("")
  const [applied, setApplied] = useState(false)

  function changeRoom(patch: Partial<ViewingRoom>) {
    setRoom(old => ({ ...old, ...patch }))
    setApplied(false)
  }

  async function choosePhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    setPhoto("")
    setMessage("")
    if (!file) return
    if (!file.type.startsWith("image/") || file.size > 20_000_000) {
      setMessage("Choose an image under 20 MB.")
      return
    }
    try { setPhoto(await imageAsJpeg(file)) }
    catch { setMessage("This image could not be opened. Try a JPEG or PNG.") }
  }

  async function analyse() {
    if (!photo || !token.trim()) return
    setBusy(true)
    setMessage("")
    try {
      const response = await fetch("/api/viewing-estimate", {
        method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + token.trim() },
        body: JSON.stringify({ image: photo }),
      })
      const data = await response.json()
      if (!response.ok || !data.suggestion) throw new Error(data.error || "Photo analysis unavailable.")
      const suggestion = data.suggestion
      changeRoom({
        kind: suggestion.kind,
        actions: suggestion.actions,
        notes: suggestion.observations.join("\n"),
      })
      setMessage("Suggestions ready. Review the room type, work and notes before adding this room.")
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Photo analysis unavailable.")
    } finally { setBusy(false) }
  }

  async function importScan(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    if (file.size > 10000) { setMessage("Scan file is too large."); return }
    try {
      const scan = parseRoomScan(await file.text())
      if (!scan) throw new Error("Invalid Brik Room Scan file.")
      changeRoom({ areaSqm: scan.areaSqm, measurementSource: "lidar" })
      setMessage("LiDAR area imported. Verify the estimated area before adding the room.")
    } catch { setMessage("Unable to read this Brik Room Scan file.") }
    event.target.value = ""
  }

  function toggleAction(action: RoomAction) {
    changeRoom({ actions: room.actions.includes(action) ? room.actions.filter(x => x !== action) : [...room.actions, action] })
  }

  function addRoom() {
    if (!room.label.trim()) { setMessage("Enter a room name first."); return }
    if (!Number.isFinite(room.areaSqm) || room.areaSqm < 0 || room.areaSqm > 1000 ||
        (room.actions.includes("flooring") && room.areaSqm <= 0)) {
      setMessage("Enter a confirmed area for flooring."); return
    }
    if (room.actions.includes("allowance") && (!Number.isFinite(room.allowanceGbp) || room.allowanceGbp <= 0)) {
      setMessage("Enter an allowance for additional works, or remove that selection."); return
    }
    if (room.actions.includes("replace") && room.kind !== "kitchen" && room.kind !== "bathroom") return
    const next = { ...room, label: room.label.trim(), id: room.id || crypto.randomUUID() }
    setRooms(old => [...old.filter(r => r.id !== next.id), next])
    setRoom(blankRoom())
    setLength(0); setWidth(0); setArUsed(false); setPhoto("")
    setApplied(false)
    setMessage("Room added to the schedule.")
  }

  function editRoom(item: ViewingRoom) {
    setRoom({ ...item, actions: [...item.actions] })
    setLength(0); setWidth(0); setArUsed(false); setPhoto(""); setMessage("Editing " + item.label + ".")
  }

  const button = "rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-800"
  const field = "w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
  return <section className="mb-6 rounded-xl border border-blue-200 bg-white p-5 shadow-sm">
    <h2 className="text-xl font-semibold text-gray-900">Viewing cost estimator</h2>
    <p className="mt-1 text-sm text-gray-600">Capture each room, review suggested work and confirm measurements. Applying the schedule updates refurbishment costs and True MAO.</p>
    <fieldset disabled={busy} className="mt-4 space-y-3">
      <label className="block text-sm font-medium">Room name
        <input className={field} value={room.label} onChange={e => changeRoom({ label: e.target.value.slice(0, 80) })} placeholder="e.g. Front bedroom" />
      </label>
      <label className="block text-sm font-medium">Room type
        <select className={field} value={room.kind} onChange={e => {
          const kind = e.target.value as RoomKind
          changeRoom({ kind, actions: room.actions.filter(a => a !== "replace" || kind === "kitchen" || kind === "bathroom") })
        }}>
          {ROOM_KINDS.map(k => <option key={k} value={k}>{k}</option>)}
        </select>
      </label>
      <label className="block text-sm font-medium">Take or select a room photo
        <input type="file" accept="image/*" capture="environment" onChange={e => void choosePhoto(e)} className="mt-1 block w-full text-sm" />
      </label>
      {photo && <div>
        {/* The preview stays in memory and is only sent when Analyse is pressed. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={photo} alt="Room photo preview" className="max-h-48 rounded-lg" />
        <label className="mt-2 block text-sm font-medium">Viewing access token
          <input type="password" autoComplete="off" className={field} value={token} onChange={e => setToken(e.target.value)} />
        </label>
        <p className="my-2 text-xs text-gray-600">Analyse sends this photo to OpenAI for review. Avoid including people or personal documents. The app does not save the photo.</p>
        <button type="button" disabled={busy || !token.trim()} onClick={() => void analyse()} className={button}>{busy ? "Analysing…" : "Analyse photo"}</button>
      </div>}
      <div className="grid gap-2 sm:grid-cols-2">
        <div className="text-sm"><label>Length (m)
          <input type="number" min="0" max="30" step="0.01" className={field} value={length || ""} onChange={e => setLength(Number(e.target.value))} />
        </label>
          <MeasureDistanceButton label="length" onMeasured={n => { setLength(n); setArUsed(true) }} />
        </div>
        <div className="text-sm"><label>Width (m)
          <input type="number" min="0" max="30" step="0.01" className={field} value={width || ""} onChange={e => setWidth(Number(e.target.value))} />
        </label>
          <MeasureDistanceButton label="width" onMeasured={n => { setWidth(n); setArUsed(true) }} />
        </div>
      </div>
      <button type="button" className={button} disabled={length <= 0 || width <= 0 || length > 30 || width > 30}
        onClick={() => changeRoom({ areaSqm: Math.round(length * width * 100) / 100, measurementSource: arUsed ? "ar" : "manual" })}>Calculate rectangular area</button>
      <label className="block text-sm font-medium">Import Brik Room Scan (LiDAR JSON)
        <input type="file" accept=".json,application/json" onChange={e => void importScan(e)} className="mt-1 block w-full text-sm" />
      </label>
      <label className="block text-sm font-medium">Confirmed floor area (m²)
        <input type="number" min="0" max="1000" step="0.01" className={field} value={room.areaSqm || ""} onChange={e => changeRoom({ areaSqm: Number(e.target.value), measurementSource: "manual" })} />
      </label>
      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm font-semibold">Confirmed work</legend>
        {ROOM_ACTIONS.filter(a => a !== "replace" || room.kind === "kitchen" || room.kind === "bathroom").map(a =>
          <label key={a} className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={room.actions.includes(a)} onChange={() => toggleAction(a)} />{actionLabels[a]}
          </label>)}
      </fieldset>
      {room.actions.includes("allowance") && <label className="block text-sm">Additional works allowance (£, including labour and materials)
        <input type="number" min="0" className={field} value={room.allowanceGbp || ""} onChange={e => changeRoom({ allowanceGbp: Number(e.target.value) })} />
      </label>}
      <label className="block text-sm font-medium">Observations and checks
        <textarea className={field} rows={3} value={room.notes} onChange={e => changeRoom({ notes: e.target.value.slice(0, 3000) })} />
      </label>
      <button type="button" className={button} onClick={addRoom}>{room.id ? "Update room" : "Add room"}</button>
    </fieldset>
    {message && <p role="status" className="mt-2 text-sm text-blue-800">{message}</p>}
    {rooms.length > 0 && <div className="mt-5 space-y-3">
      <h3 className="font-semibold">Room schedule</h3>
      {rooms.map(r => <div key={r.id} className="rounded-lg border p-3">
        <p className="font-medium">{r.label} · {r.areaSqm || "—"} m²</p>
        <p className="text-xs text-gray-600">{r.actions.map(a => actionLabels[a]).join(", ") || "No work selected"}</p>
        <div className="mt-2 flex gap-2">
          <button type="button" className={button} onClick={() => editRoom(r)}>Edit</button>
          <button type="button" className={button} onClick={() => {
            setRooms(old => old.filter(x => x.id !== r.id)); setApplied(false)
            if (room.id === r.id) setRoom(blankRoom())
          }}>Remove</button>
        </div>
      </div>)}
      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold">Whole-property works</legend>
        {(["rewire", "boiler", "roof"] as const).map(key => <label key={key} className="flex gap-2 text-sm">
          <input type="checkbox" checked={major[key]} onChange={e => {
            setMajor(old => ({ ...old, [key]: e.target.checked })); setApplied(false)
          }} />{key}
        </label>)}
      </fieldset>
      <button type="button" className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white" onClick={() => {
        onApply(rooms, major); setApplied(true)
      }}>Apply reviewed schedule to deal</button>
      {applied && <p role="status" className="text-sm text-green-800">Schedule applied. Review the cost breakdown and True MAO below.</p>}
    </div>}
    <p className="mt-4 text-xs text-gray-600">Estimates use the Brik cost library. AR requires a compatible browser and device. Verify dimensions and obtain trade quotes for specialist or hidden work.</p>
  </section>
}
