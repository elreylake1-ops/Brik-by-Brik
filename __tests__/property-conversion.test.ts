import { describe, expect, it } from "vitest"
import {
  bedroomFlags, compareConversion, examplePlan, exportPlansSvg, roomArea, splitRoom, suggestSplits, validatePlan,
} from "../lib/property-conversion"
import type { DealInputs } from "../types/deal"

const base: DealInputs = {
  purchasePrice: 140000, gdv: 190000, refurbCost: 20000,
  stampDuty: 0, legalCosts: 0, saleCosts: 0, bridgeTermMonths: 0,
}

describe("property conversion", () => {
  it("splits a room without changing its total area or mutating the original", () => {
    const original = examplePlan()
    const next = splitRoom(original, "living", "width", 2.5)
    expect(original.rooms).toHaveLength(4)
    expect(next.rooms).toHaveLength(5)
    expect(next.rooms.filter(r => r.kind === "bedroom")).toHaveLength(3)
    expect(next.rooms.reduce((sum, r) => sum + roomArea(r), 0)).toBe(64)
    expect(validatePlan(next)).toEqual([])
  })
  it("rejects invalid splits and overlapping or out-of-bounds rooms", () => {
    const plan = examplePlan()
    expect(() => splitRoom(plan, "living", "width", 5)).toThrow()
    expect(() => splitRoom(plan, "missing", "width", 1)).toThrow()
    plan.rooms[1].x = 1
    expect(validatePlan(plan).some(e => e.includes("overlaps"))).toBe(true)
    plan.rooms[1].x = 99
    expect(validatePlan(plan).some(e => e.includes("outside"))).toBe(true)
  })
  it("flags small bedrooms and screens suggestions", () => {
    const plan = examplePlan()
    const next = splitRoom(plan, "living", "width", 4)
    expect(bedroomFlags(next)).toHaveLength(1)
    const suggestions = suggestSplits(plan)
    expect(suggestions.some(s => s.roomId === "living" && s.axis === "width")).toBe(true)
    expect(suggestions.every(s => s.newArea >= 6.51)).toBe(true)
  })
  it("uses the existing finance model and adds conversion costs once", () => {
    const comparison = compareConversion(base, 12000, 225000)
    expect(comparison.proposed.refurbCost).toBe(32000)
    expect(comparison.profitChange).toBe(23000)
    expect(comparison.proposedResult.trueMao.fifteenPercent)
      .toBeGreaterThan(comparison.currentResult.trueMao.fifteenPercent)
    expect(base.refurbCost).toBe(20000)
  })
  it("rejects invalid financial inputs", () => {
    expect(() => compareConversion(base, -1, 225000)).toThrow()
    expect(() => compareConversion(base, 1, NaN)).toThrow()
  })
  it("exports both plans with escaped room names", () => {
    const original = examplePlan()
    original.rooms[0].name = "<script> & Bedroom"
    const svg = exportPlansSvg(original, splitRoom(original, "living", "width", 2.5))
    expect(svg).toContain("&lt;script&gt; &amp; Bedroom")
    expect(svg).toContain("Proposed layout")
    expect(svg).not.toContain("<script>")
  })
})
