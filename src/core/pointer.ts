import type { PointerEvent as ReactPointerEvent } from 'react'
import type { SurfacePoint } from '../domain/calibration'

/**
 * 把指针事件换算为采集面归一坐标（0–100，按边框宽/高独立归一）。
 * 刻意不夹取：指针被捕获后可能移出画板，越界坐标要交给校准/练习区判定处理，
 * 不能在边界上贴成假点。
 */
export function surfacePoint(event: ReactPointerEvent<SVGSVGElement>): SurfacePoint {
  const bounds = event.currentTarget.getBoundingClientRect()
  const width = Math.max(1, bounds.width)
  const height = Math.max(1, bounds.height)
  const x = ((event.clientX - bounds.left) / width) * 100
  const y = ((event.clientY - bounds.top) / height) * 100
  return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 }
}
