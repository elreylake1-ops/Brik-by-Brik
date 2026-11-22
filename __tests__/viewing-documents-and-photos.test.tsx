import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"
import LenderConditionPage from "@/app/saved-deals/[id]/lender-condition/page"
import ScheduleOfWorksPage from "@/app/saved-deals/[id]/schedule-of-works/page"
import { parseAddEvidence } from "@/lib/viewing-assessment/request-validation"

const { authorize, load, getDeal } = vi.hoisted(() => ({
  authorize: vi.fn(),
  load: vi.fn(),
  getDeal: vi.fn(),
}))
vi.mock("@/lib/auth/require-operator-page", () => ({ requireOperatorPage: authorize }))
vi.mock("@/lib/refurb-integration/deps", () => ({ getRefurbDeps: () => ({ getDeal }) }))
vi.mock("@/lib/refurb-integration/plan-service", () => ({ getProposalAndCurrent: load }))

const props = { params: Promise.resolve({ id: "synthetic-deal" }), searchParams: Promise.resolve({ assessmentId: "viewing-1" }) }
const detail = { blobs: [{ evidenceId: "photo-1" }] }
const record = {
  version: 2,
  confirmedAt: "2026-11-22T10:00:00.000Z",
  analysisSource: "SIMULATED",
  acceptedItems: [{
    itemId: "roof",
    label: "Roof works",
    area: "roof",
    kind: "ENGINE_SCOPE",
    sources: [{
      reviewedObservation: "PRIVATE OFFER GBP 231456",
      evidence: [
        { evidenceId: "photo-1", photoRegisteredAt: "2026-11-22T09:01:00.000Z", timestampSeconds: 0, room: "PRIVATE MAO 563412" },
        { evidenceId: "frame-2", timestampSeconds: 2.5, room: "Loft" },
      ],
    }],
  }],
  computation: {
    financialImpact: { trueMao: 619283, profit: 789123 },
    schedule: {
      timeline: { totalWorkingDaysWithContingency: 9, totalCalendarWeeks: 2, phases: [{ phase: 1, label: "External work", workingDays: 7, trades: ["roofing"] }] },
      unscheduledItems: [{ itemId: "electrics", label: "Electrical inspection" }],
      assumptions: ["Parallel trades included"],
    },
  },
}

describe("Viewing documents", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    getDeal.mockResolvedValue({ address: "1 Synthetic Lane", purchasePrice: 342165 })
    load.mockResolvedValue({ current: { stale: false, record }, detail })
  })

  it("uses reviewed evidence and omits private financial fields and free-text observations from the lender brochure", async () => {
    const html = renderToStaticMarkup(await LenderConditionPage(props))
    expect(authorize).toHaveBeenCalledWith("/saved-deals/synthetic-deal/lender-condition?assessmentId=viewing-1", "synthetic-deal")
    expect(load).toHaveBeenCalledWith(expect.anything(), "synthetic-deal", "viewing-1")
    expect(html).toContain("Property Condition Brochure")
    expect(html).toContain("/viewing-1/evidence/photo-1/image")
    expect(html).toContain("Photo registered 2026-11-22T09:01:00.000Z")
    expect(html).toContain("Video position 2.50 s")
    expect(html).toContain("Image unavailable")
    expect(html).not.toMatch(/231456|342165|619283|789123|profit|MAO|Brik Engine/i)
  })

  it("stops before loading records if authorization rejects the operator", async () => {
    authorize.mockRejectedValueOnce(new Error("Sign-in required"))
    await expect(LenderConditionPage(props)).rejects.toThrow("Sign-in required")
    expect(load).not.toHaveBeenCalled()
    expect(getDeal).not.toHaveBeenCalled()
  })

  it("withholds stale outputs and shows duration and outstanding inspections from the confirmed schedule", async () => {
    const html = renderToStaticMarkup(await ScheduleOfWorksPage(props))
    expect(html).toContain("9 working days including contingency")
    expect(html).toContain("Electrical inspection")
    load.mockResolvedValue({ current: { stale: true, record }, detail })
    expect(renderToStaticMarkup(await ScheduleOfWorksPage(props))).not.toContain("External work")
    expect(renderToStaticMarkup(await LenderConditionPage(props))).not.toContain("photo-1/image")
  })
})

describe("Room photo evidence", () => {
  const clip = { filename: "viewing-photo.jpg", mimeType: "image/jpeg", sizeBytes: 1000, durationSeconds: 0 }
  const frames = [{ timestampSeconds: 0, room: "Kitchen" }]
  it("registers one JPEG with a room and no video time", () => {
    expect(parseAddEvidence({ clip, frames })).toEqual({ ok: true, value: { clip: { ...clip, contentSha256: null }, frames } })
  })
  it("rejects photo metadata that could be mistaken for multiple frames or a video time", () => {
    expect(parseAddEvidence({ clip, frames: [...frames, ...frames] }).ok).toBe(false)
    expect(parseAddEvidence({ clip, frames: [{ timestampSeconds: 0 }] }).ok).toBe(false)
    expect(parseAddEvidence({ clip, frames: [{ timestampSeconds: 1, room: "Kitchen" }] }).ok).toBe(false)
    expect(parseAddEvidence({ clip: { ...clip, durationSeconds: 3 }, frames }).ok).toBe(false)
  })
})
