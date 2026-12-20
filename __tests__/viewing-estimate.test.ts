import { describe, expect, it, vi, afterEach } from "vitest"
import { parseVisualSuggestion, viewingRoomTasks } from "@/lib/viewing-estimate/schedule"
import { parseRoomScan } from "@/lib/viewing-estimate/scan-import"
import { analyzeViewingImage, tokenMatches, validJpegDataUrl } from "@/lib/viewing-estimate/vision-server"
import { generateTasksFromScope } from "@/lib/engine/scope-to-tasks"
import { analyzeDealWithRefurb } from "@/lib/engine/analyze-deal-with-refurb"
import { POST } from "@/app/api/viewing-estimate/route"
import type { ViewingRoom } from "@/types/viewing-estimate"
import type { RefurbScopeInput } from "@/types/scope"

const room: ViewingRoom = {
  id: "r1", label: "Front bedroom", kind: "bedroom", areaSqm: 12,
  actions: ["decorate", "flooring"], allowanceGbp: 0, notes: "Paint worn",
}
const scope: RefurbScopeInput = {
  bedrooms: 3, bathrooms: 1, kitchen: { scope: "full_replace", size: "medium" },
  bathroom: { scope: "full_replace" }, bedroom: { scope: "cosmetic_refresh" },
  flooring: { replaceWholeProperty: true },
  majorWorks: { rewire: false, boiler: true, roof: false },
  viewingRooms: [room],
}
const jpeg = "data:image/jpeg;base64,/9j/AAAB"

afterEach(() => { vi.unstubAllEnvs() })

describe("viewing estimates", () => {
  it("filters unsupported suggestions and rejects malformed output", () => {
    expect(parseVisualSuggestion({ kind: "bedroom", observations: ["Worn"], actions: ["replace", "decorate", "decorate"] }))
      .toEqual({ kind: "bedroom", observations: ["Worn"], actions: ["decorate"] })
    expect(parseVisualSuggestion({ kind: "bedroom", observations: [], actions: ["rewire"] })).toBeNull()
  })
  it("uses confirmed floor area and keeps separate room task identifiers", () => {
    const tasks = viewingRoomTasks([room, { ...room, id: "r2", label: "Back bedroom", areaSqm: 20 }])
    expect(new Set(tasks.map(t => t.id)).size).toBe(tasks.length)
    const floors = tasks.filter(t => t.scope === "flooring_replacement")
    expect(floors.map(t => t.quantity)).toEqual([12, 20])
    expect(floors[0].totalCost).toBeGreaterThan(216)
  })
  it("flags missing area and includes manual allowances", () => {
    const tasks = viewingRoomTasks([{ ...room, areaSqm: 0, actions: ["flooring", "allowance"], allowanceGbp: 850 }])
    expect(tasks.some(t => t.warnings.length > 0)).toBe(true)
    expect(tasks.find(t => t.scope === "manual_allowance")?.totalCost).toBe(850)
  })
  it("replaces aggregate room costs while retaining whole-property works once", () => {
    const tasks = generateTasksFromScope(scope)
    expect(tasks.some(t => t.room === "kitchen")).toBe(false)
    expect(tasks.some(t => t.room === "Front bedroom")).toBe(true)
    expect(tasks.some(t => t.scope === "boiler")).toBe(true)
    const inputs = { purchasePrice: 120000, gdv: 200000, refurbCost: 0, stampDuty: 0, legalCosts: 2000, saleCosts: 3000, bridgeTermMonths: 6 }
    const a = analyzeDealWithRefurb(inputs, scope)
    const b = analyzeDealWithRefurb(inputs, { ...scope, viewingRooms: [{ ...room, actions: [...room.actions, "allowance"], allowanceGbp: 1000 }] })
    expect(b.deal.trueMao.fifteenPercent).toBeLessThan(a.deal.trueMao.fifteenPercent)
    expect(b.viewingRooms?.length).toBe(1)
  })
  it("validates LiDAR imports", () => {
    const scan = { version: 1, areaSqm: 15.2, floorCount: 1, wallCount: 4, method: "roomplan-floor-bounds" }
    expect(parseRoomScan(JSON.stringify(scan))?.areaSqm).toBe(15.2)
    expect(parseRoomScan(JSON.stringify({ ...scan, areaSqm: -1 }))).toBeNull()
    expect(parseRoomScan("invalid")).toBeNull()
  })
  it("validates image and token inputs", () => {
    expect(validJpegDataUrl(jpeg)).toBe(true)
    expect(validJpegDataUrl("data:image/svg+xml;base64,AAAA")).toBe(false)
    expect(tokenMatches("secret", "secret")).toBe(true)
    expect(tokenMatches("", "")).toBe(false)
    expect(tokenMatches("wrong", "secret")).toBe(false)
  })
  it("parses a structured provider response and rejects incomplete responses", async () => {
    const suggestion = { kind: "kitchen", observations: ["Worn units"], actions: ["replace"] }
    const fetcher = vi.fn().mockResolvedValue(Response.json({
      status: "completed", output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify(suggestion) }] }],
    }))
    expect(await analyzeViewingImage(jpeg, "test-key", "test-model", fetcher)).toEqual(suggestion)
    expect(JSON.parse(fetcher.mock.calls[0][1].body).store).toBe(false)
    const failed = vi.fn().mockResolvedValue(Response.json({ status: "incomplete" }))
    await expect(analyzeViewingImage(jpeg, "test-key", "test-model", failed)).rejects.toThrow()
  })
  it("fails closed when unconfigured or unauthorised", async () => {
    vi.stubEnv("BRIK_VIEWING_ACCESS_TOKEN", "")
    vi.stubEnv("OPENAI_API_KEY", "")
    expect((await POST(new Request("https://example.test/api/viewing-estimate", { method: "POST" }))).status).toBe(503)
    vi.stubEnv("BRIK_VIEWING_ACCESS_TOKEN", "long-test-token")
    vi.stubEnv("OPENAI_API_KEY", "test-key")
    expect((await POST(new Request("https://example.test/api/viewing-estimate", { method: "POST" }))).status).toBe(401)
  })
})
