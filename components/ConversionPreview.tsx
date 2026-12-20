"use client"

import type { FloorPlan, Room, RoomKind } from "../lib/property-conversion"
import { roomArea } from "../lib/property-conversion"

const colours: Record<RoomKind, string> = {
  bedroom: "#b9d9f4", living: "#bce4d0", kitchen: "#f7d6a3",
  bathroom: "#d8c6ec", hall: "#dce1e8", other: "#e5e7eb",
}
type Point = [number, number, number]
function corners(r: Room, z: number): Point[] {
  return [[r.x, r.y, z], [r.x + r.width, r.y, z],
    [r.x + r.width, r.y + r.depth, z], [r.x, r.y + r.depth, z]]
}
function points(values: number[][]) { return values.map(p => p.join(",")).join(" ") }

export function PlanPreview({ plan, image, onPoint }: {
  plan: FloorPlan
  image: string | null
  onPoint?: (x: number, y: number) => void
}) {
  const width = Math.max(plan.width, 0.1), depth = Math.max(plan.depth, 0.1)
  return (
    <svg viewBox={"-0.35 -0.35 " + (width + 0.7) + " " + (depth + 0.7)}
      className="w-full rounded-lg border border-slate-300 bg-slate-50"
      role="img" aria-label="Schematic floor plan"
      onClick={event => {
        if (!onPoint) return
        const svg = event.currentTarget
        const matrix = svg.getScreenCTM()
        if (!matrix) return
        const p = svg.createSVGPoint()
        p.x = event.clientX
        p.y = event.clientY
        const q = p.matrixTransform(matrix.inverse())
        if (q.x >= 0 && q.y >= 0 && q.x <= width && q.y <= depth) {
          onPoint(Math.round(q.x * 20) / 20, Math.round(q.y * 20) / 20)
        }
      }}>
      <rect width={width} height={depth} fill="#fff" stroke="#334155" strokeWidth=".04" />
      {image && <image href={image} width={width} height={depth} preserveAspectRatio="none" opacity=".65" />}
      {plan.rooms.filter(r => r.width > 0 && r.depth > 0).map(r => (
        <g key={r.id}>
          <rect x={r.x} y={r.y} width={r.width} height={r.depth}
            fill={colours[r.kind]} fillOpacity={image ? ".5" : ".95"} stroke="#334155" strokeWidth=".035" />
          <text x={r.x + r.width / 2} y={r.y + r.depth / 2}
            textAnchor="middle" fill="#172033" fontSize={Math.min(.32, r.width / 7, r.depth / 5)}>
            {r.name}
            <tspan x={r.x + r.width / 2} dy="1.35em">{roomArea(r).toFixed(2)} m²</tspan>
          </text>
        </g>
      ))}
    </svg>
  )
}

// Orthographic cutaway, using the same measured coordinates as the 2D plan.
export function CutawayPreview({ plan, angle }: { plan: FloorPlan; angle: number }) {
  const a = angle * Math.PI / 180, c = Math.cos(a), s = Math.sin(a)
  const project = ([x, y, z]: Point): number[] => [
    x * c - y * s, (x * s + y * c) * .48 - z * .9,
  ]
  const all = corners({ id: "", name: "", kind: "other", x: 0, y: 0,
    width: Math.max(plan.width, .1), depth: Math.max(plan.depth, .1) }, 0)
    .flatMap(p => [project(p), project([p[0], p[1], 2.4])])
  const minX = Math.min(...all.map(p => p[0])) - .3, maxX = Math.max(...all.map(p => p[0])) + .3
  const minY = Math.min(...all.map(p => p[1])) - .3, maxY = Math.max(...all.map(p => p[1])) + .3
  const walls: { polygon: number[][]; depth: number }[] = []
  for (const room of plan.rooms.filter(r => r.width > 0 && r.depth > 0)) {
    const bottom = corners(room, 0), top = corners(room, 2.4)
    const normals = [[0, -1], [1, 0], [0, 1], [-1, 0]]
    for (let i = 0; i < 4; i++) {
      // Omit the near-facing walls so the interior remains visible.
      if (normals[i][0] * s + normals[i][1] * c >= -.00001) continue
      const j = (i + 1) % 4
      walls.push({
        polygon: [bottom[i], bottom[j], top[j], top[i]].map(project),
        depth: (bottom[i][0] + bottom[j][0]) * s + (bottom[i][1] + bottom[j][1]) * c,
      })
    }
  }
  walls.sort((a, b) => a.depth - b.depth)
  return (
    <svg viewBox={[minX, minY, maxX - minX, maxY - minY].join(" ")}
      className="w-full rounded-lg border border-slate-300 bg-slate-100"
      style={{ minHeight: 260 }} role="img" aria-label="Rotatable schematic 3D cutaway">
      {plan.rooms.filter(r => r.width > 0 && r.depth > 0).map(r => (
        <polygon key={r.id} points={points(corners(r, 0).map(project))}
          fill={colours[r.kind]} stroke="#475569" strokeWidth=".025" />
      ))}
      {walls.map((w, i) => <polygon key={i} points={points(w.polygon)}
        fill="#e2e8f0" stroke="#64748b" strokeWidth=".025" />)}
    </svg>
  )
}

// A perspective view from the centre of one room. Openings require a measured survey.
export function RoomPreview({ room, direction }: { room: Room; direction: number }) {
  const a = direction * Math.PI / 180, c = Math.cos(a), s = Math.sin(a)
  const cx = room.x + room.width / 2, cy = room.y + room.depth / 2
  const view = ([x, y, z]: Point): Point => [
    (x - cx) * c - (y - cy) * s, z - 1.55, (x - cx) * s + (y - cy) * c,
  ]
  function clip(poly: Point[]): Point[] {
    const result: Point[] = [], near = .08
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length]
      if (p[2] >= near) result.push(p)
      if ((p[2] >= near) !== (q[2] >= near)) {
        const t = (near - p[2]) / (q[2] - p[2])
        result.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1]), near])
      }
    }
    return result
  }
  const bottom = corners(room, 0), top = corners(room, 2.4)
  const surfaces: { vertices: Point[]; fill: string }[] = [
    { vertices: bottom, fill: colours[room.kind] },
    { vertices: top, fill: "#f8fafc" },
    ...bottom.map((p, i) => ({
      vertices: [p, bottom[(i + 1) % 4], top[(i + 1) % 4], top[i]],
      fill: i % 2 ? "#cbd5e1" : "#e2e8f0",
    })),
  ]
  return (
    <svg viewBox="0 0 600 320" className="w-full rounded-lg border border-slate-300 bg-slate-100"
      role="img" aria-label={"Schematic interior of " + room.name}>
      {surfaces.map(surface => ({ ...surface, polygon: clip(surface.vertices.map(view)) }))
        .filter(surface => surface.polygon.length >= 3).map(surface => (
          <polygon key={surface.fill + surface.vertices[0].join(",")} points={points(surface.polygon.map(([x, y, z]) =>
            [300 + x * 240 / z, 160 - y * 240 / z]))}
            fill={surface.fill} stroke="#64748b" strokeWidth="1" />
        ))}
    </svg>
  )
}
