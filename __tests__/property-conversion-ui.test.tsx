// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import PropertyConversionStudio from "../components/PropertyConversionStudio"

let root: Root | undefined
let host: HTMLDivElement | undefined
afterEach(() => {
  if (root) act(() => root?.unmount())
  host?.remove()
  root = undefined
})

describe("property conversion studio", () => {
  it("shows the example, creates a bedroom and opens the 3D preview", () => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
    host = document.createElement("div")
    document.body.append(host)
    root = createRoot(host)
    const onApply = vi.fn()
    act(() => root?.render(<PropertyConversionStudio currentDeal={{
      purchasePrice: 140000, gdv: 190000, refurbCost: 20000,
      stampDuty: 0, legalCosts: 0, saleCosts: 0, bridgeTermMonths: 12,
    }} onApply={onApply} />))
    const button = (text: string) => Array.from(host!.querySelectorAll("button"))
      .find(b => b.textContent?.includes(text))!
    act(() => button("Create proposed bedroom").click())
    expect(host.textContent).toContain("Proposed bedroom added")
    act(() => button("3D cutaway").click())
    expect(host.querySelector('[aria-label="Rotatable schematic 3D cutaway"]')).toBeTruthy()
    expect(button("Apply proposal to calculator").disabled).toBe(true)
    expect(onApply).not.toHaveBeenCalled()
  })
})
