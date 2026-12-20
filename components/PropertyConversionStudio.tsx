"use client"

import { useEffect, useState } from "react"
import type { DealInputs } from "../types/deal"
import {
  bedroomFlags, compareConversion, examplePlan, exportPlansSvg, roomArea, roomKinds, splitRoom, suggestSplits, validatePlan,
  type FloorPlan, type Room, type RoomKind,
} from "../lib/property-conversion"
import { CutawayPreview, PlanPreview, RoomPreview } from "./ConversionPreview"

const fieldClass = "w-full rounded border border-slate-300 bg-white px-2 py-2 text-sm text-slate-900"
const buttonClass = "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 hover:bg-slate-100 disabled:opacity-50"
const checks = [
  "Dimensions checked on site",
  "Structure and building control reviewed",
  "Daylight, ventilation and escape reviewed",
  "Living space and access reviewed",
  "Planning and HMO licensing checked where applicable",
  "Sold comparables and lender requirements checked",
]
const money = (n: number) => new Intl.NumberFormat("en-GB", {
  style: "currency", currency: "GBP", maximumFractionDigits: 0,
}).format(n)
function cleanDeal(deal: DealInputs): DealInputs {
  return Object.fromEntries(Object.entries(deal).map(([key, value]) =>
    [key, Number.isFinite(value) ? Math.max(0, value) : 0])) as DealInputs
}

function NumberField({ label, value, onChange, max }: {
  label: string; value: number; onChange: (n: number) => void; max?: number
}) {
  return <label className="grid gap-1 text-sm text-slate-700">
    {label}
    <input className={fieldClass} type="number" min="0" max={max} step="any" value={value}
      onChange={e => onChange(Math.max(0, Number(e.target.value) || 0))} />
  </label>
}

function download(name: string, contents: string, type: string) {
  const url = URL.createObjectURL(new Blob([contents], { type }))
  const link = document.createElement("a")
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export default function PropertyConversionStudio({ currentDeal, onApply }: {
  currentDeal: DealInputs
  onApply: (deal: DealInputs) => void
}) {
  const [original, setOriginal] = useState<FloorPlan>(examplePlan)
  const [proposed, setProposed] = useState<FloorPlan>(examplePlan)
  const [mode, setMode] = useState<"original" | "proposed">("proposed")
  const [image, setImage] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState("living")
  const [splitAxis, setSplitAxis] = useState<"width" | "depth">("width")
  const [offset, setOffset] = useState(2.5)
  const [view, setView] = useState<"plan" | "cutaway" | "room">("plan")
  const [angle, setAngle] = useState(35)
  const [direction, setDirection] = useState(0)
  const [drawing, setDrawing] = useState(false)
  const [corner, setCorner] = useState<[number, number] | null>(null)
  const [base, setBase] = useState<DealInputs>(() => cleanDeal(currentDeal))
  const [extra, setExtra] = useState(0)
  const [gdv, setGdv] = useState(0)
  const [evidence, setEvidence] = useState("")
  const [reviewed, setReviewed] = useState<string[]>([])
  const [message, setMessage] = useState("")
  const plan = mode === "original" ? original : proposed
  const setPlan = mode === "original" ? setOriginal : setProposed
  const selected = plan.rooms.find(r => r.id === selectedId)
  const errors = validatePlan(plan)
  const proposedErrors = validatePlan(proposed)
  const originalErrors = validatePlan(original)
  const financial = compareConversion(base, extra, gdv)
  const ready = !proposedErrors.length && !originalErrors.length &&
    proposed.rooms.length > 0 && original.rooms.length > 0 && base.gdv > 0 && base.purchasePrice > 0 && gdv > 0

  useEffect(() => () => { if (image) URL.revokeObjectURL(image) }, [image])

  function updateRoom(patch: Partial<Room>) {
    setPlan(p => ({ ...p, rooms: p.rooms.map(r => r.id === selectedId ? { ...r, ...patch } : r) }))
  }
  function addRoom(x: number, y: number, width: number, depth: number) {
    const id = crypto.randomUUID()
    setPlan(p => ({ ...p, rooms: [...p.rooms, {
      id, name: "New bedroom", kind: "bedroom", x, y, width, depth,
    }] }))
    setSelectedId(id)
  }
  function doSplit(id = selectedId, axis = splitAxis, distance = offset) {
    try {
      const next = splitRoom(proposed, id, axis, distance)
      const added = next.rooms.find(room => !proposed.rooms.some(old => old.id === room.id))
      setProposed(next)
      if (added) setSelectedId(added.id)
      setMessage("Proposed bedroom added. Check its name, dimensions and access.")
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to split room.")
    }
  }
  function resetExample() {
    setOriginal(examplePlan())
    setProposed(examplePlan())
    setSelectedId("living")
    setMode("proposed")
    setImage(null)
    setDrawing(false)
    setCorner(null)
    setReviewed([])
    setEvidence("")
    setMessage("Example floor plan loaded.")
  }
  function report() {
    const describe = (p: FloorPlan) => [
      "Floor envelope " + p.width + " × " + p.depth + " m",
      ...p.rooms.map(r => r.name + " (" + r.kind + ") at " + r.x + ", " + r.y +
        " m · " + r.width.toFixed(2) + " × " + r.depth.toFixed(2) + " m · " + roomArea(r).toFixed(2) + " m²"),
    ].join("\n")
    download("brik-conversion-brief.txt", [
      "Brik by Brik — Property Conversion Brief",
      "Concept only. Rectangular rooms, zero wall thickness, assumed 2.4 m ceiling. Openings and structure require survey.",
      "\nExisting layout\n" + describe(original),
      "\nProposed layout\n" + describe(proposed),
      "\nCost and value comparison",
      "Purchase " + money(base.purchasePrice),
      "Existing refurbishment " + money(base.refurbCost),
      "Additional conversion works " + money(extra),
      "Existing GDV " + money(base.gdv),
      "Proposed GDV " + money(gdv),
      "Estimated profit " + money(financial.proposedResult.profit),
      "Calculator 15% MAO estimate " + money(financial.proposedResult.trueMao.fifteenPercent),
      "\nReview checks",
      ...checks.map(c => (reviewed.includes(c) ? "[Reviewed] " : "[Pending] ") + c),
      ...bedroomFlags(proposed),
      "\nEvidence and works notes\n" + (evidence || "No evidence recorded."),
      "\nBuilder to confirm measured quantities, walls, doors, services, fire protection, finishes and pricing.",
    ].join("\n"), "text/plain;charset=utf-8")
  }

  return <section className="mt-6 rounded-2xl border border-slate-300 bg-white p-4 text-slate-900 shadow-sm sm:p-6">
    <h2 className="text-xl font-bold">Property Conversion Studio</h2>
    <p className="mt-1 text-sm text-slate-600">Explore measured layouts, compare conversion costs and prepare a builder’s brief. The starting plan is an example.</p>
    <div className="mt-4 flex flex-wrap gap-2">
      <button className={buttonClass} onClick={() => {
        setOriginal({ width: 8, depth: 8, rooms: [] })
        setProposed({ width: 8, depth: 8, rooms: [] })
        setMode("original"); setSelectedId(""); setImage(null); setDrawing(false); setCorner(null)
        setReviewed([]); setEvidence(""); setMessage("Blank plan ready. Enter the measured floor dimensions.")
      }}>Start measured plan</button>
      <button className={buttonClass} onClick={resetExample}>Load example</button>
    </div>
    <div className="mt-5 flex flex-wrap gap-2">
      {(["original", "proposed"] as const).map(m => <button key={m} className={buttonClass}
        aria-pressed={mode === m} onClick={() => { setMode(m); setDrawing(false); setCorner(null); setView("plan") }}>
        {m === "original" ? "Existing layout" : "Proposed layout"}
      </button>)}
    </div>
    <div className="mt-3 grid gap-3 sm:grid-cols-2">
      <NumberField label="Floor width (m)" value={plan.width} max={100}
        onChange={width => setPlan(p => ({ ...p, width }))} />
      <NumberField label="Floor depth (m)" value={plan.depth} max={100}
        onChange={depth => setPlan(p => ({ ...p, depth }))} />
    </div>
    <p className="mt-2 text-xs text-slate-600">This editor models one rectangular floor envelope using rectangular rooms. Coordinates start at the top left. Wall thickness and openings are omitted.</p>
    {mode === "original" && <div className="mt-3 grid gap-2">
      <label className="text-sm">Optional local floor-plan image
        <input className={fieldClass} type="file" accept="image/png,image/jpeg,image/webp"
          onChange={e => {
            const file = e.target.files?.[0]
            if (!file) return
            if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 10 * 1024 * 1024) {
              setMessage("Choose a PNG, JPEG or WebP image up to 10 MB."); return
            }
            setImage(URL.createObjectURL(file)); setMessage("Image loaded locally. Align its outer edges with the floor dimensions.")
          }} />
      </label>
      <p className="text-xs text-slate-600">Crop the image to the floor boundary first. It is stretched to the entered width and depth for tracing. The image stays in this browser session.</p>
      <button className={buttonClass} onClick={() => {
        if (!originalErrors.length) {
          setProposed({ ...original, rooms: original.rooms.map(r => ({ ...r })) })
          setMode("proposed"); setMessage("Existing layout copied to proposed layout.")
        } else setMessage("Correct the existing plan errors first.")
      }}>Copy existing layout to proposed</button>
    </div>}
    <div className="mt-4 flex flex-wrap gap-2">
      {(["plan", "cutaway", "room"] as const).map(v => <button key={v} className={buttonClass}
        aria-pressed={view === v} onClick={() => { setView(v); setDrawing(false); setCorner(null) }}>
        {v === "plan" ? "2D plan" : v === "cutaway" ? "3D cutaway" : "Room view"}
      </button>)}
    </div>
    {errors.length ? <ul className="mt-3 rounded bg-amber-50 p-3 text-sm text-amber-900">
      {errors.map((e, i) => <li key={i}>{e}</li>)}
    </ul> : <div className="mt-3">
      {view === "plan" && <PlanPreview plan={plan} image={image} onPoint={drawing ? (x, y) => {
        if (!corner) { setCorner([x, y]); return }
        const width = Math.abs(x - corner[0]), depth = Math.abs(y - corner[1])
        if (width > 0 && depth > 0) {
          addRoom(Math.min(x, corner[0]), Math.min(y, corner[1]), width, depth)
          setDrawing(false); setCorner(null)
        }
      } : undefined} />}
      {view === "cutaway" && <>
        <CutawayPreview plan={plan} angle={angle} />
        <label className="mt-2 grid text-sm">Rotate view
          <input type="range" min="0" max="360" value={angle} onChange={e => setAngle(Number(e.target.value))} />
        </label>
      </>}
      {view === "room" && (selected ? <>
        <RoomPreview room={selected} direction={direction} />
        <label className="mt-2 grid text-sm">Look around {selected.name}
          <input type="range" min="0" max="360" value={direction} onChange={e => setDirection(Number(e.target.value))} />
        </label>
      </> : <p className="text-sm">Select a room below to view its interior.</p>)}
    </div>}
    {view === "plan" && <button className={buttonClass + " mt-2"} onClick={() => {
      setDrawing(!drawing); setCorner(null)
    }}>{drawing ? "Cancel drawing" : "Draw a room"}</button>}
    {drawing && <p className="mt-1 text-sm text-blue-800">{corner ? "Click the opposite corner." : "Click two opposite corners on the plan."}</p>}
    <div className="mt-4 grid gap-3 rounded-xl bg-slate-50 p-3">
      <label className="grid gap-1 text-sm">Edit room
        <select className={fieldClass} value={selectedId} onChange={e => setSelectedId(e.target.value)}>
          <option value="">Select a room</option>
          {plan.rooms.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
        </select>
      </label>
      {selected && <>
        <label className="grid gap-1 text-sm">Room name
          <input className={fieldClass} value={selected.name} onChange={e => updateRoom({ name: e.target.value })} />
        </label>
        <label className="grid gap-1 text-sm">Room use
          <select className={fieldClass} value={selected.kind} onChange={e => updateRoom({ kind: e.target.value as RoomKind })}>
            {roomKinds.map(k => <option key={k} value={k}>{k}</option>)}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-3">
          {(["x", "y", "width", "depth"] as const).map(k => <NumberField key={k}
            label={k + " (m)"} value={selected[k]} onChange={n => updateRoom({ [k]: n })} />)}
        </div>
        <p className="text-sm">Room area {roomArea(selected).toFixed(2)} m²</p>
        <button className={buttonClass} onClick={() => {
          setPlan(p => ({ ...p, rooms: p.rooms.filter(r => r.id !== selectedId) })); setSelectedId("")
        }}>Remove selected room</button>
      </>}
      <button className={buttonClass} onClick={() => addRoom(0, 0, 1, 1)}>Add room by dimensions</button>
    </div>
    {mode === "proposed" && selected && <div className="mt-4 grid gap-3 rounded-xl border border-blue-200 bg-blue-50 p-4">
      <h3 className="font-semibold">Split {selected.name}</h3>
      <label className="grid gap-1 text-sm">Divide along
        <select className={fieldClass} value={splitAxis} onChange={e => setSplitAxis(e.target.value as "width" | "depth")}>
          <option value="width">Width</option><option value="depth">Depth</option>
        </select>
      </label>
      <NumberField label="Distance from room edge (m)" value={offset} onChange={setOffset} />
      <p className="text-sm">The second section becomes a proposed bedroom. Confirm a workable door and escape route.</p>
      <button className={buttonClass} onClick={() => doSplit()}>Create proposed bedroom</button>
    </div>}
    {mode === "proposed" && suggestSplits(proposed).length > 0 && <div className="mt-4 rounded-xl bg-slate-50 p-4">
      <h3 className="font-semibold">Suggested divisions</h3>
      <p className="mt-1 text-xs text-slate-600">Preliminary geometric suggestions. Each divides a room in half and checks indicative area and width.</p>
      <div className="mt-2 grid gap-2">
        {suggestSplits(proposed).map(s => <button key={s.roomId + s.axis} className={buttonClass + " text-left"}
          onClick={() => doSplit(s.roomId, s.axis, s.offset)}>
          Split {s.roomName} across {s.axis} · new bedroom {s.newArea.toFixed(2)} m²
        </button>)}
      </div>
    </div>}
    {bedroomFlags(proposed).map(flag => <p key={flag} className="mt-2 text-sm text-amber-800">{flag}</p>)}
    <h3 className="mt-6 font-semibold">Financial comparison</h3>
    <button className={buttonClass + " mt-2"} onClick={() => {
      setBase(cleanDeal(currentDeal)); setMessage("Current calculator inputs loaded as the comparison baseline.")
    }}>Load current calculator inputs</button>
    <div className="mt-3 grid gap-3 sm:grid-cols-2">
      {([
        ["purchasePrice", "Purchase price (£)"], ["refurbCost", "Existing refurbishment (£)"],
        ["gdv", "Existing layout GDV (£)"], ["stampDuty", "Stamp duty (£)"],
        ["legalCosts", "Legal costs (£)"], ["saleCosts", "Sale costs (£)"],
        ["bridgeTermMonths", "Bridge term (months)"],
      ] as const).map(([key, label]) => <NumberField key={key} label={label} value={base[key]}
        onChange={n => setBase(b => ({ ...b, [key]: n }))} />)}
      <NumberField label="Extra conversion works and contingency (£)" value={extra} onChange={setExtra} />
      <NumberField label="Proposed GDV from comparables (£)" value={gdv} onChange={setGdv} />
    </div>
    <div className="mt-4 overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead><tr className="border-b"><th className="py-2">Metric</th><th>Existing</th><th>Proposed</th></tr></thead>
        <tbody>
          {([
            ["Refurbishment", base.refurbCost, financial.proposed.refurbCost],
            ["GDV", base.gdv, gdv],
            ["Total cost", financial.currentResult.totalCost, financial.proposedResult.totalCost],
            ["Profit", financial.currentResult.profit, financial.proposedResult.profit],
            ["15% MAO estimate", financial.currentResult.trueMao.fifteenPercent, financial.proposedResult.trueMao.fifteenPercent],
          ] as const).map(([label, a, b]) => <tr key={label} className="border-b border-slate-100">
            <th className="py-2 pr-2 font-medium">{label}</th><td>{money(a)}</td><td>{money(b)}</td>
          </tr>)}
        </tbody>
      </table>
    </div>
    <p className="mt-2 text-xs text-slate-600">Uses the existing calculator’s purchase-based finance assumptions. GDV and works are entered estimates. Confirm costs, tax and valuation independently.</p>
    <h3 className="mt-5 font-semibold">Due diligence and builder’s brief</h3>
    <div className="mt-2 grid gap-2">
      {checks.map(c => <label key={c} className="flex items-start gap-2 text-sm">
        <input type="checkbox" checked={reviewed.includes(c)} onChange={e => setReviewed(prev =>
          e.target.checked ? [...prev, c] : prev.filter(v => v !== c))} />{c}
      </label>)}
      <label className="grid gap-1 text-sm">Comparable sales, assumptions and works notes
        <textarea className={fieldClass} rows={4} value={evidence} onChange={e => setEvidence(e.target.value)}
          placeholder="Record addresses, sold dates, prices, survey findings and cost sources." />
      </label>
    </div>
    <div className="mt-4 flex flex-wrap gap-2">
      <button className={buttonClass} disabled={!!originalErrors.length || !!proposedErrors.length ||
        !original.rooms.length || !proposed.rooms.length} onClick={() => {
          download("brik-conversion-plans.svg", exportPlansSvg(original, proposed), "image/svg+xml")
        }}>Export 2D plans</button>
      <button className={buttonClass} disabled={!ready} onClick={report}>Export conversion brief</button>
      <button className="rounded-lg bg-blue-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
        disabled={!ready} onClick={() => {
          onApply(financial.proposed)
          setMessage("Proposed GDV and total refurbishment applied to the calculator in manual mode.")
        }}>Apply proposal to calculator</button>
    </div>
    <p className="mt-2 text-xs text-slate-600">Applying replaces the calculator inputs and switches off task-based refurbishment. This workspace is held in memory. Export the brief before leaving. Review checks remain your responsibility.</p>
    {message && <p role="status" className="mt-3 rounded bg-slate-100 p-2 text-sm">{message}</p>}
  </section>
}
