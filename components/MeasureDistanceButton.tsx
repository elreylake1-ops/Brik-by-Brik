"use client"

import { useEffect, useRef, useState } from "react"

type Point = { x: number; y: number; z: number }
type Pose = { transform: { position: Point } }
type Hit = { getPose: (space: object) => Pose | null }
type Frame = {
  getHitTestResults: (source: object) => Hit[]
  getViewerPose: (space: object) => { views: object[] } | null
}
type Session = {
  requestReferenceSpace: (type: string) => Promise<object>
  requestHitTestSource: (options: { space: object }) => Promise<{ cancel: () => void }>
  updateRenderState: (state: { baseLayer: object }) => void
  requestAnimationFrame: (callback: (time: number, frame: Frame) => void) => number
  addEventListener: (type: string, callback: () => void) => void
  end: () => Promise<void>
}
type XR = {
  isSessionSupported: (mode: string) => Promise<boolean>
  requestSession: (mode: string, options: { requiredFeatures: string[] }) => Promise<Session>
}
type Layer = { framebuffer: WebGLFramebuffer; getViewport: (view: object) => { x: number; y: number; width: number; height: number } }
type LayerConstructor = new (session: Session, gl: WebGLRenderingContext) => Layer

function getXR() {
  return (navigator as unknown as { xr?: XR }).xr
}

export function MeasureDistanceButton({ label, onMeasured }: { label: string; onMeasured: (metres: number) => void }) {
  const sessionRef = useRef<Session | null>(null)
  const [supported, setSupported] = useState(false)
  const [active, setActive] = useState(false)
  const [message, setMessage] = useState("")

  useEffect(() => {
    let mounted = true
    const xr = getXR()
    if (xr) void xr.isSessionSupported("immersive-ar").then(ok => { if (mounted) setSupported(ok) }).catch(() => {})
    return () => {
      mounted = false
      if (sessionRef.current) void sessionRef.current.end().catch(() => {})
    }
  }, [])

  async function start() {
    const xr = getXR()
    const XRLayer = (globalThis as unknown as { XRWebGLLayer?: LayerConstructor }).XRWebGLLayer
    if (!xr || !XRLayer) return
    let session: Session | null = null
    try {
      session = await xr.requestSession("immersive-ar", { requiredFeatures: ["local", "hit-test"] })
      sessionRef.current = session
      setActive(true)
      setMessage("Aim at a surface and tap twice to measure.")
      const canvas = document.createElement("canvas")
      const gl = canvas.getContext("webgl", { alpha: true }) as (WebGLRenderingContext & { makeXRCompatible?: () => Promise<void> }) | null
      if (!gl?.makeXRCompatible) throw new Error("WebGL unavailable")
      await gl.makeXRCompatible()
      const layer = new XRLayer(session, gl)
      session.updateRenderState({ baseLayer: layer })
      const local = await session.requestReferenceSpace("local")
      const viewer = await session.requestReferenceSpace("viewer")
      const source = await session.requestHitTestSource({ space: viewer })
      let last: Point | null = null
      let lastTime = 0
      let first: Point | null = null
      let completed = false
      session.addEventListener("end", () => {
        source.cancel()
        sessionRef.current = null
        setActive(false)
        if (!completed) setMessage("Measurement cancelled. Enter the distance manually or try again.")
      })
      session.addEventListener("select", () => {
        if (!last || performance.now() - lastTime > 300) return
        if (!first) { first = { ...last }; return }
        const distance = Math.hypot(last.x - first.x, last.y - first.y, last.z - first.z)
        if (distance < 0.1 || distance > 30) return
        completed = true
        onMeasured(Math.round(distance * 100) / 100)
        setMessage("Distance captured. Verify it before applying.")
        void session?.end().catch(() => {})
      })
      const current = session
      function frame(_time: number, f: Frame) {
        const pose = f.getViewerPose(local)
        const hit = f.getHitTestResults(source)[0]?.getPose(local)
        last = hit ? { ...hit.transform.position, x: hit.transform.position.x, y: hit.transform.position.y, z: hit.transform.position.z } : null
        lastTime = performance.now()
        gl!.bindFramebuffer(gl!.FRAMEBUFFER, layer.framebuffer)
        gl!.disable(gl!.SCISSOR_TEST)
        gl!.clearColor(0, 0, 0, 0)
        gl!.clear(gl!.COLOR_BUFFER_BIT | gl!.DEPTH_BUFFER_BIT)
        if (pose && last) {
          gl!.enable(gl!.SCISSOR_TEST)
          gl!.clearColor(0.1, 1, 0.3, 1)
          for (const view of pose.views) {
            const v = layer.getViewport(view)
            gl!.scissor(v.x + Math.floor(v.width / 2) - 5, v.y + Math.floor(v.height / 2) - 5, 10, 10)
            gl!.clear(gl!.COLOR_BUFFER_BIT)
          }
          gl!.disable(gl!.SCISSOR_TEST)
        }
        if (!completed) current.requestAnimationFrame(frame)
      }
      current.requestAnimationFrame(frame)
    } catch {
      if (session) await session.end().catch(() => {})
      sessionRef.current = null
      setActive(false)
      setMessage("AR measurement is unavailable here. Please enter the distance manually.")
    }
  }

  return <div className="space-y-1">
    {supported && <button type="button" disabled={active} onClick={() => void start()} className="rounded border px-3 py-2 text-sm">
      Measure {label} with AR
    </button>}
    {message && <p role="status" className="text-xs text-gray-600">{message}</p>}
  </div>
}
