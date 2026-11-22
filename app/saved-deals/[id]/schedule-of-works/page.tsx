import { notFound } from "next/navigation"
import { requireOperatorPage } from "@/lib/auth/require-operator-page"
import { draftMarker } from "@/lib/refurb-integration/builder-pack"
import { getRefurbDeps } from "@/lib/refurb-integration/deps"
import { getProposalAndCurrent } from "@/lib/refurb-integration/plan-service"

export const dynamic = "force-dynamic"

export default async function ScheduleOfWorksPage({ params, searchParams }: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ assessmentId?: string }>
}) {
  const { id } = await params
  const { assessmentId } = await searchParams
  const path = `/saved-deals/${encodeURIComponent(id)}`
  await requireOperatorPage(`${path}/schedule-of-works?assessmentId=${encodeURIComponent(assessmentId ?? "")}`, id)
  if (!assessmentId || !/^[A-Za-z0-9:_.-]{1,150}$/.test(assessmentId)) notFound()

  const deps = getRefurbDeps()
  const [deal, viewing] = await Promise.all([deps.getDeal(id), getProposalAndCurrent(deps, id, assessmentId)])
  if (!deal || !viewing?.current) notFound()

  const { record, stale } = viewing.current
  const { timeline, unscheduledItems, assumptions } = record.computation.schedule
  const { simulatedDataWarning } = draftMarker(record.analysisSource)

  return (
    <main className="mx-auto max-w-3xl space-y-5 bg-white p-6 text-slate-950 print:p-0">
      <a className="text-sm underline print:hidden" href={`${path}/viewing?assessment=${encodeURIComponent(assessmentId)}`}>Back to Viewing Assessment</a>
      <header>
        <h1 className="text-2xl font-bold">Schedule of Works</h1>
        <p>{deal.address}</p>
        <p className="text-sm">Draft · Confirmed scope version {record.version} · {record.confirmedAt.slice(0, 10)}</p>
      </header>
      {simulatedDataWarning && <p role="note">{simulatedDataWarning}</p>}
      {stale ? (
        <p role="alert">The evidence or measurements have changed. Confirm the updated scope to regenerate the schedule.</p>
      ) : (
        <>
          {timeline ? (
            <section>
              <h2 className="font-semibold">Provisional programme</h2>
              <p>{timeline.totalWorkingDaysWithContingency} working days including contingency, about {timeline.totalCalendarWeeks} weeks.</p>
              <ol className="list-decimal space-y-2 pl-5">
                {timeline.phases.map((phase) => (
                  <li key={phase.phase}>
                    <strong>{phase.label}</strong> · {phase.workingDays} working days
                    <p className="text-sm">{phase.trades.map((trade) => trade.replace(/_/g, " ")).join(", ")}</p>
                  </li>
                ))}
              </ol>
            </section>
          ) : <p>A programme could not be calculated from this confirmed scope.</p>}
          {unscheduledItems.length > 0 && (
            <section>
              <h2 className="font-semibold">Works requiring separate scheduling</h2>
              <ul className="list-disc pl-5">{unscheduledItems.map((item) => <li key={item.itemId}>{item.label}</li>)}</ul>
            </section>
          )}
          <section>
            <h2 className="font-semibold">Assumptions and limitations</h2>
            <ul className="list-disc pl-5">
              {[...new Set([...assumptions, ...(timeline?.assumptions ?? []), ...(timeline?.warnings ?? [])])].map((note) => <li key={note}>{note}</li>)}
              <li>Confirm sequencing and durations with the contractor before work starts.</li>
            </ul>
          </section>
        </>
      )}
    </main>
  )
}
