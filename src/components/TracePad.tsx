import { useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import { readTrace, templates } from '../domain/geometry'
import type { Point } from '../domain/geometry'
import {
  isInsideCardArea,
  stationCode,
  toCardPoint,
  type Calibration,
} from '../domain/calibration'
import { surfacePoint } from '../core/pointer'

const points = (route: Point[]) => route.map(({ x, y }) => x + ',' + y).join(' ')

type ActiveStroke = {
  pointer: number
  /** 落笔瞬间钉住的校准版本；校准中途启用新版也不影响本笔，直到抬手。 */
  frame: Calibration | undefined
  route: Point[]
  /** 本笔是否曾划出练习区（划出后又划回也保持 true，整笔判废）。 */
  outside: boolean
}

type Props = {
  gesture: string
  value: string
  /** 当前台号生效的校准；只在落笔时被读取并钉进 ActiveStroke。 */
  calibration?: Calibration
  onRecord: (value: string, frame?: Calibration) => void
}

export default function TracePad({ gesture, value, calibration, onRecord }: Props) {
  const [drawing, setDrawing] = useState<Point[] | null>(null)
  const [excursion, setExcursion] = useState(false)
  const [rejected, setRejected] = useState<Point[] | null>(null)
  const [notice, setNotice] = useState('')
  const active = useRef<ActiveStroke | null>(null)
  const reference = templates[gesture] ?? []
  const trail = drawing ?? rejected ?? readTrace(value) ?? []
  const trailTone = rejected || excursion ? 'warn' : 'good'

  function start(event: PointerEvent<SVGSVGElement>) {
    if (active.current || event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    // 关键：本笔使用落笔那一刻的校准版本，之后校准更新与本笔无关。
    const frame = calibration
    const first = toCardPoint(surfacePoint(event), frame)
    active.current = { pointer: event.pointerId, frame, route: [first], outside: !isInsideCardArea(first) }
    setRejected(null)
    setNotice('')
    setExcursion(active.current.outside)
    setDrawing(active.current.route.slice())
  }

  function append(event: PointerEvent<SVGSVGElement>) {
    const stroke = active.current
    if (!stroke || stroke.pointer !== event.pointerId) return
    // 始终用本笔钉住的旧校准换算，而不是当前最新校准。
    const point = toCardPoint(surfacePoint(event), stroke.frame)
    const last = stroke.route.at(-1)
    if (stroke.route.length < 2000 && (last?.x !== point.x || last.y !== point.y)) {
      stroke.route.push(point)
      if (!isInsideCardArea(point)) stroke.outside = true
    }
    setExcursion(stroke.outside)
    return stroke
  }

  function finish(event: PointerEvent<SVGSVGElement>, keep: boolean) {
    const stroke = active.current
    if (!stroke || stroke.pointer !== event.pointerId) return
    if (keep) append(event)
    active.current = null
    setDrawing(null)
    setExcursion(false)
    if (!keep) return
    if (stroke.outside) {
      // 划出练习区（哪怕又划回来）整笔不录入；坐标没有被夹到边框，不存在贴边判分。
      setRejected(stroke.route.slice())
      setNotice('本笔手指划出了本机练习区（划出后又划回也算），整笔需重录；越界触点不夹取、不贴边判分，请重新描一笔。')
      return
    }
    if (stroke.route.length > 1) {
      setRejected(null)
      setNotice('')
      onRecord(points(stroke.route).replaceAll(' ', ';'), stroke.frame)
    }
  }

  return <div className="trace-capture">
    <p id="trace-instructions">沿虚线从起点拖到终点。触点按落笔时的本机校准换算到课卡 0–100 坐标；手指划出练习区需整笔重录，贴边触点不判分。松开后自动填入触点坐标，也可以手动录入。</p>
    <svg className="plot-diagram trace-pad" data-testid="trace-pad" aria-label="手势采集画板" aria-describedby="trace-instructions" role="img"
      viewBox="0 0 100 100" preserveAspectRatio="none" onPointerDown={start} onPointerMove={event => {
        const stroke = append(event)
        if (stroke) setDrawing(stroke.route.slice())
      }} onPointerUp={event => finish(event, true)} onPointerCancel={event => finish(event, false)} onLostPointerCapture={event => finish(event, false)}>
      <polyline points={points(reference)} data-tone="neutral" />
      {reference[0] && <circle cx={reference[0].x} cy={reference[0].y} r="2" />}
      {trail.length > 0 && <polyline points={points(trail)} data-tone={trailTone} />}
    </svg>
    <p className="trace-frame-badge" data-testid="trace-frame-badge">
      {calibration
        ? `本板当前为${stationCode(calibration.station)}校准第 ${calibration.version} 版（偏差 ${calibration.deviation.toFixed(1)} 格）；新落笔用此版，在画的一笔沿用落笔版本到抬手。`
        : '本机台号尚未校准：按画板边框默认归一记录；完成四角校准后新落笔自动改用校准版。'}
    </p>
    {notice && <p className="trace-notice" role="alert" data-testid="trace-reject">{notice}</p>}
    {excursion && !notice && <p className="trace-notice" role="status" data-testid="trace-excursion">已划出练习区，本笔抬手后将作废，请回到区内重描或结束后重录。</p>}
  </div>
}
