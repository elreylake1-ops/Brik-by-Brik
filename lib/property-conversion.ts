import type { DealInputs } from "../types/deal"
import { analyzeDeal } from "./calculations"

export type RoomKind = "bedroom" | "living" | "kitchen" | "bathroom" | "hall" | "other"
export type Room = {
  id: string
  name: string
  kind: RoomKind
  x: number
  y: number
  width: number
  depth: number
}
export type FloorPlan = { width: number; depth: number; rooms: Room[] }
export const roomKinds: RoomKind[] = ["bedroom", "living", "kitchen", "bathroom", "hall", "other"]

// A demonstration only. All dimensions are in metres.
export function examplePlan(): FloorPlan {
  return {
    width: 8, depth: 8,
    rooms: [
      { id: "bed1", name: "Bedroom 1", kind: "bedroom", x: 0, y: 0, width: 4, depth: 3 },
      { id: "bed2", name: "Bedroom 2", kind: "bedroom", x: 4, y: 0, width: 4, depth: 3 },
      { id: "living", name: "Living room", kind: "living", x: 0, y: 3, width: 5, depth: 5 },
      { id: "services", name: "Kitchen / services", kind: "kitchen", x: 5, y: 3, width: 3, depth: 5 },
    ],
  }
}

export function validatePlan(plan: FloorPlan): string[] {
  const errors: string[] = []
  if (![plan.width, plan.depth].every(n => Number.isFinite(n) && n > 0 && n <= 100)) {
    errors.push("Floor dimensions must be between 0 and 100 metres.")
  }
  const ids = new Set<string>()
  for (const room of plan.rooms) {
    if (ids.has(room.id)) errors.push("Room identifiers must be unique.")
    ids.add(room.id)
    if (![room.x, room.y, room.width, room.depth].every(Number.isFinite) ||
      room.x < 0 || room.y < 0 || room.width <= 0 || room.depth <= 0 ||
      room.x + room.width > plan.width + 0.00001 || room.y + room.depth > plan.depth + 0.00001) {
      errors.push(room.name + " is outside the floor boundary or has invalid dimensions.")
    }
  }
  for (let i = 0; i < plan.rooms.length; i++) {
    for (let j = i + 1; j < plan.rooms.length; j++) {
      const a = plan.rooms[i], b = plan.rooms[j]
      if (Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) > 0.00001 &&
        Math.min(a.y + a.depth, b.y + b.depth) - Math.max(a.y, b.y) > 0.00001) {
        errors.push(a.name + " overlaps " + b.name + ".")
      }
    }
  }
  return errors
}

export function splitRoom(plan: FloorPlan, id: string, axis: "width" | "depth", offset: number): FloorPlan {
  const source = plan.rooms.find(room => room.id === id)
  if (!source || !Number.isFinite(offset) || offset <= 0 || offset >= source[axis]) {
    throw new Error("The dividing wall must be inside the selected room.")
  }
  if (validatePlan(plan).length) throw new Error("Correct the floor plan dimensions before splitting.")
  const first = { ...source, [axis]: offset }
  let newId = id + "-split"
  while (plan.rooms.some(room => room.id === newId)) newId += "-split"
  const second: Room = {
    ...source, id: newId, name: "Proposed bedroom", kind: "bedroom",
    [axis]: source[axis] - offset,
    ...(axis === "width" ? { x: source.x + offset } : { y: source.y + offset }),
  }
  return { ...plan, rooms: plan.rooms.flatMap(room => room.id === id ? [first, second] : [room]) }
}

export function roomArea(room: Room): number { return room.width * room.depth }

export function bedroomFlags(plan: FloorPlan): string[] {
  return plan.rooms.filter(room => room.kind === "bedroom" && roomArea(room) < 6.51)
    .map(room => room.name + " is below 6.51 m². Check applicable HMO licence conditions and local standards.")
}

// Screening assumptions for suggestions only. These are not planning or building standards.
export function suggestSplits(plan: FloorPlan) {
  if (validatePlan(plan).length) return []
  const suggestions: { roomId: string; roomName: string; axis: "width" | "depth"; offset: number; newArea: number; retainedArea: number }[] = []
  for (const room of plan.rooms.filter(r => ["living", "other", "bedroom"].includes(r.kind))) {
    for (const axis of ["width", "depth"] as const) {
      const offset = room[axis] / 2
      const other = axis === "width" ? room.depth : room.width
      const area = offset * other
      if (offset < 2 || other < 2 || area < 6.51) continue
      // Preserve a minimum indicative living area for this simple screening model.
      if (room.kind === "living" && area < 10) continue
      suggestions.push({ roomId: room.id, roomName: room.name, axis, offset, newArea: area, retainedArea: area })
    }
  }
  return suggestions.sort((a, b) => b.newArea - a.newArea).slice(0, 6)
}

function escapeXml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&apos;")
}

export function exportPlansSvg(original: FloorPlan, proposed: FloorPlan): string {
  if (validatePlan(original).length || validatePlan(proposed).length) {
    throw new Error("Correct the plans before exporting.")
  }
  const colours: Record<RoomKind, string> = {
    bedroom: "#b9d9f4", living: "#bce4d0", kitchen: "#f7d6a3",
    bathroom: "#d8c6ec", hall: "#dce1e8", other: "#e5e7eb",
  }
  const width = original.width + proposed.width + 3
  const height = Math.max(original.depth, proposed.depth) + 3
  function draw(plan: FloorPlan, x: number, title: string) {
    return '<g transform="translate(' + x + ' 1.5)">' +
      '<text y="-0.5" font-size=".38" font-weight="bold">' + title + '</text>' +
      '<rect width="' + plan.width + '" height="' + plan.depth + '" fill="white" stroke="#334155" stroke-width=".04"/>' +
      plan.rooms.map(r => {
        const size = Math.min(.32, r.width / 7, r.depth / 5)
        return '<g><rect x="' + r.x + '" y="' + r.y + '" width="' + r.width +
          '" height="' + r.depth + '" fill="' + colours[r.kind] + '" stroke="#334155" stroke-width=".035"/>' +
          '<text x="' + (r.x + r.width / 2) + '" y="' + (r.y + r.depth / 2) +
          '" font-size="' + size + '" text-anchor="middle">' + escapeXml(r.name) +
          '<tspan x="' + (r.x + r.width / 2) + '" dy="1.35em">' + roomArea(r).toFixed(2) + ' m²</tspan></text></g>'
      }).join("") + '</g>'
  }
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + width + ' ' + height +
    '" font-family="Arial, sans-serif">' + draw(original, 1, "Existing layout") +
    draw(proposed, original.width + 2, "Proposed layout") +
    '<text x="1" y="' + (height - .3) + '" font-size=".25">Concept only · dimensions in metres · survey required</text></svg>'
}

export function compareConversion(base: DealInputs, extraWorks: number, proposedGdv: number) {
  if (![...Object.values(base), extraWorks, proposedGdv].every(n => Number.isFinite(n) && n >= 0)) {
    throw new Error("Deal values must be finite and non-negative.")
  }
  const proposed = { ...base, refurbCost: base.refurbCost + extraWorks, gdv: proposedGdv }
  const currentResult = analyzeDeal(base)
  const proposedResult = analyzeDeal(proposed)
  return {
    proposed, currentResult, proposedResult,
    valueChange: proposedGdv - base.gdv,
    profitChange: proposedResult.profit - currentResult.profit,
  }
}
