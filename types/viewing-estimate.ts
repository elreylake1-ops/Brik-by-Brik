export const ROOM_KINDS = ["kitchen", "bathroom", "bedroom", "other"] as const
export type RoomKind = typeof ROOM_KINDS[number]

export const ROOM_ACTIONS = ["decorate", "flooring", "replace", "allowance"] as const
export type RoomAction = typeof ROOM_ACTIONS[number]

export type ViewingRoom = {
  id: string
  label: string
  kind: RoomKind
  areaSqm: number
  measurementSource?: "manual" | "ar" | "lidar"
  actions: RoomAction[]
  allowanceGbp: number
  notes: string
}

export type VisualSuggestion = {
  kind: RoomKind
  observations: string[]
  actions: RoomAction[]
}
