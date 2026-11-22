import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { requireOperatorPage } from "@/lib/auth/require-operator-page"
import { draftMarker } from "@/lib/refurb-integration/builder-pack"
import { getRefurbDeps } from "@/lib/refurb-integration/deps"
import { getProposalAndCurrent } from "@/lib/refurb-integration/plan-service"

export const dynamic = "force-dynamic"
export const metadata: Metadata = {
  title: "Property Condition Brochure",
  description: "A draft summary of reviewed property condition and selected evidence.",
}

export default async function LenderConditionPage({ params, searchParams }: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ assessmentId?: string }>
}) {
  const { id } = await params
  const { assessmentId } = await searchParams
  const path = `/saved-deals/${encodeURIComponent(id)}`
  await requireOperatorPage(`${path}/lender-condition?assessmentId=${encodeURIComponent(assessmentId ?? "")}`, id)
  if (!assessmentId || !/^[A-Za-z0-9:_.-]{1,150}$/.test(assessmentId)) notFound()

  const deps = getRefurbDeps()
  const [deal, viewing] = await Promise.all([deps.getDeal(id), getProposalAndCurrent(deps, id, assessmentId)])
  if (!deal || !viewing?.current) notFound()

  const { record, stale } = viewing.current
  const { simulatedDataWarning } = draftMarker(record.analysisSource)
  const storedImages = new Set(viewing.detail.blobs.map((blob) => blob.evidenceId))
  const imageBase = `/api${path}/viewing-assessments/${encodeURIComponent(assessmentId)}/evidence`

  return (
    <main className="mx-auto max-w-3xl space-y-6 bg-white p-6 text-slate-950 print:p-0">
      <a className="text-sm underline print:hidden" href={`${path}/viewing?assessment=${encodeURIComponent(assessmentId)}`}>Back to Viewing Assessment</a>
      <header>
        <h1 className="text-2xl font-bold">Property Condition Brochure</h1>
        <p>{deal.address}</p>
        <p className="text-sm">Draft for review · Confirmed scope version {record.version} · {record.confirmedAt.slice(0, 10)}</p>
      </header>
      {simulatedDataWarning && <p role="note">{simulatedDataWarning}</p>}
      {stale ? (
        <p role="alert">The evidence or measurements have changed. Confirm the updated scope to generate the brochure.</p>
      ) : (
        <>
          <p className="text-sm">This summary covers areas with reviewed evidence and confirmed work. A qualified professional should verify the condition on site.</p>
          {record.acceptedItems.length === 0 && <p>No work items were confirmed for this assessment.</p>}
          {record.acceptedItems.map((item) => {
            const evidence = [...new Map(item.sources.flatMap((source) =>
              source.evidence.map((ref) => [ref.evidenceId, ref] as const)
            )).values()]
            return (
              <section key={item.itemId} className="space-y-2 border-t pt-3">
                <h2 className="font-semibold">{item.label}</h2>
                <p className="text-sm">{item.kind === "SPECIALIST_INSPECTION" ? "Specialist inspection required." : "Works included in the confirmed scope."}</p>
                <ul className="grid gap-4 sm:grid-cols-2">
                  {evidence.map((ref) => (
                    <li key={ref.evidenceId} className="break-inside-avoid">
                      <figure>
                        {storedImages.has(ref.evidenceId) || ref.evidenceId.startsWith("ev_") ? (
                          // eslint-disable-next-line @next/next/no-img-element -- this authenticated image must load directly from the browser
                          <img className="max-h-56 max-w-full object-contain" src={`${imageBase}/${encodeURIComponent(ref.evidenceId)}/image`} alt="Reviewed condition evidence" />
                        ) : <p className="text-sm">Image unavailable</p>}
                        <figcaption className="text-sm">{item.area} · {ref.photoRegisteredAt ? `Photo registered ${ref.photoRegisteredAt}` : `Video position ${ref.timestampSeconds.toFixed(2)} s`}</figcaption>
                      </figure>
                    </li>
                  ))}
                </ul>
              </section>
            )
          })}
          <p className="text-sm">Review the photographs and remove any identifying or sensitive material before sharing.</p>
        </>
      )}
    </main>
  )
}
