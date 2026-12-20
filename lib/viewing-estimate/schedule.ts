import { ROOM_ACTIONS, ROOM_KINDS, type ViewingRoom, type VisualSuggestion } from "@/types/viewing-estimate"
import type { GeneratedRefurbTask, RefurbTaskTemplate } from "@/types/refurb"
import { TASK_TEMPLATES } from "@/lib/data/task-cost-library"

export function parseVisualSuggestion(value: unknown): VisualSuggestion | null {
  if (!value || typeof value !== "object") return null
  const v = value as Record<string, unknown>
  if (!ROOM_KINDS.includes(v.kind as VisualSuggestion["kind"]) ||
      !Array.isArray(v.observations) || !v.observations.every(x => typeof x === "string") ||
      !Array.isArray(v.actions) || !v.actions.every(x => ROOM_ACTIONS.includes(x))) return null
  const kind = v.kind as VisualSuggestion["kind"]
  const actions = [...new Set(v.actions)] as VisualSuggestion["actions"]
  return {
    kind,
    observations: (v.observations as string[]).slice(0, 8).map(x => x.slice(0, 300)),
    actions: actions.filter(x => x !== "allowance" && (x !== "replace" || kind === "kitchen" || kind === "bathroom")),
  }
}

function makeTask(template: RefurbTaskTemplate, room: ViewingRoom, quantity = 1): GeneratedRefurbTask {
  const labourCost = template.labourDays * template.dayRate * quantity
  return {
    ...template,
    id: room.id + ":" + template.id,
    dependency: template.dependency ? room.id + ":" + template.dependency : undefined,
    room: room.label,
    quantity,
    labourCost,
    totalCost: labourCost + template.materialCost * quantity,
    assumptionsUsed: ["Viewing scope confirmed by operator for " + room.label + "."],
    warnings: [],
  }
}

export function viewingRoomTasks(rooms: ViewingRoom[]): GeneratedRefurbTask[] {
  const tasks: GeneratedRefurbTask[] = []
  for (const room of rooms) {
    const actions = new Set(room.actions)
    const replacement = actions.has("replace") && (room.kind === "kitchen" || room.kind === "bathroom")
    if (replacement) {
      for (const template of TASK_TEMPLATES.filter(t => t.room === room.kind && t.scope === "full_replace")) {
        tasks.push(makeTask(template, room))
      }
    } else if (actions.has("decorate")) {
      const template = TASK_TEMPLATES.find(t => t.id === "bedroom-cosmetic-decoration")
      if (template) tasks.push(makeTask({ ...template, taskName: "Wall and ceiling decoration (standard room allowance)" }, room))
    }
    if (actions.has("flooring")) {
      if (!Number.isFinite(room.areaSqm) || room.areaSqm <= 0 || room.areaSqm > 1000) {
        tasks.push({
          id: room.id + ":floor-unmeasured", room: room.label, scope: "flooring",
          taskName: "Flooring requires a confirmed area", trade: "carpenter",
          labourDays: 0, dayRate: 0, materialCost: 0, scalingRule: "fixed",
          quantity: 1, labourCost: 0, totalCost: 0, assumptionsUsed: [],
          warnings: ["Flooring for " + room.label + " is uncosted until an area is confirmed."],
        })
      } else {
        const template = TASK_TEMPLATES.find(t => t.id === "flooring-whole-property-laminate")
        if (template) tasks.push(makeTask({
          ...template, taskName: "Laminate supply and fit (per sqm)", scalingRule: "per_sqm",
          labourDays: 0.5 / 40, materialCost: 18,
        }, room, room.areaSqm))
      }
    }
    if (actions.has("allowance")) {
      const amount = Number.isFinite(room.allowanceGbp) ? Math.max(0, room.allowanceGbp) : 0
      tasks.push({
        id: room.id + ":allowance", room: room.label, scope: "manual_allowance",
        taskName: "Additional works allowance", trade: "builder", labourDays: 0,
        dayRate: 0, materialCost: amount, scalingRule: "fixed", quantity: 1,
        labourCost: 0, totalCost: amount, assumptionsUsed: ["Operator allowance, includes any labour and materials."],
        warnings: amount === 0 ? ["Additional works for " + room.label + " are uncosted."] : [],
      })
    }
  }
  return tasks
}
