import { useEffect, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import { Button } from '../library'
import { surfacePoint } from '../core/pointer'
import { useWorkspace, workspace } from '../store'
import {
  CALIBRATION_TOLERANCE,
  CORNER_STEPS,
  demoCornerTaps,
  fitCalibration,
  fitThreeCornerTransform,
  projectCardToSurface,
  stationCode,
  type Calibration,
  type StationId,
  type SurfacePoint,
} from '../domain/calibration'

type Outcome =
  | { kind: 'success'; calibration: Calibration }
  | { kind: 'fail'; deviation: number | null; message: string }

type Props = {
  station: StationId
  onClose: () => void
}

const GRID_LINES = [20, 40, 60, 80]

export default function CalibrationDialog({ station, onClose }: Props) {
  const { calibrations } = useWorkspace()
  const active = calibrations[station]
  const [taps, setTaps] = useState<SurfacePoint[]>([])
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const [saveError, setSaveError] = useState('')
  const dialogRef = useRef<HTMLElement>(null)

  useEffect(() => {
    dialogRef.current?.focus()
  }, [])

  const nextVersion = (active?.version ?? 0) + 1
  const stepIndex = Math.min(taps.length, CORNER_STEPS.length - 1)
  const step = CORNER_STEPS[stepIndex]

  // 前三角拟合出的练习区边框与第四角预测位置（点选过程中与判定后都用于叠图）。
  const previewTransform = taps.length >= 3 ? fitThreeCornerTransform(taps.slice(0, 3)) : null
  const predictedFourth = previewTransform ? projectCardToSurface(previewTransform, CORNER_STEPS[3].card) : null
  const residual = outcome?.kind === 'fail' && outcome.deviation !== null && taps.length === 4
    ? { from: predictedFourth ?? taps[3], to: taps[3] }
    : outcome?.kind === 'success'
      ? { from: outcome.calibration.predictedFourth, to: outcome.calibration.taps[3] }
      : predictedFourth && taps.length === 4
        ? { from: predictedFourth, to: taps[3] }
        : null

  function complete(nextTaps: SurfacePoint[]) {
    const result = fitCalibration(nextTaps, station, nextVersion, new Date().toISOString())
    if (!result.ok) {
      setOutcome({ kind: 'fail', deviation: result.deviation, message: result.error })
      return
    }
    const error = workspace.saveCalibration(result.calibration)
    if (error) {
      setSaveError(error)
      return
    }
    setOutcome({ kind: 'success', calibration: result.calibration })
  }

  function addTap(event: PointerEvent<SVGSVGElement>) {
    if (event.button !== 0 || outcome || taps.length >= CORNER_STEPS.length) return
    const point = surfacePoint(event)
    const nextTaps = [...taps, point]
    setTaps(nextTaps)
    setSaveError('')
    if (nextTaps.length === CORNER_STEPS.length) complete(nextTaps)
  }

  function fillDemo() {
    const nextTaps = demoCornerTaps(station)
    setTaps(nextTaps)
    setOutcome(null)
    setSaveError('')
    complete(nextTaps)
  }

  function reset() {
    setTaps([])
    setOutcome(null)
    setSaveError('')
  }

  function undo() {
    setTaps(current => current.slice(0, -1))
    setOutcome(null)
    setSaveError('')
  }

  const framePoints = predictedFourth && taps.length >= 3
    ? [...taps.slice(0, 3), predictedFourth]
    : taps.length >= 3 ? taps.slice(0, 3) : []
  const residualTone = outcome?.kind === 'success' ? 'good' : 'warn'

  return <div className="calib-layer" onKeyDown={event => { if (event.key === 'Escape') onClose() }}>
    <section className="calib-dialog" role="dialog" aria-modal="true" aria-labelledby="calib-dialog-heading"
      data-testid="calibration-dialog" ref={dialogRef} tabIndex={-1}>
      <div className="editor-title">
        <h2 id="calib-dialog-heading">{stationCode(station)} · 本机练习区校准</h2>
        <Button onClick={onClose} aria-label="关闭校准" data-testid="calibration-close">关闭</Button>
      </div>

      <p className="calib-step" data-testid="calib-step">
        {outcome?.kind === 'success'
          ? '四角校验通过，新版校准已启用。'
          : outcome?.kind === 'fail'
            ? '第四角偏差超限，本次校准未启用。'
            : taps.length < 4
              ? `第 ${taps.length + 1} / 4 角：请点按${step.label}——${step.hint}。`
              : '正在计算第四角偏差…'}
      </p>

      <svg className="plot-diagram calib-canvas" data-testid="calib-canvas" aria-label="校准角点点选画板"
        viewBox="0 0 100 100" preserveAspectRatio="none" role="img" onPointerDown={addTap}>
        {GRID_LINES.map(value => <g key={value} className="calib-grid">
          <line x1={value} y1={0} x2={value} y2={100} />
          <line x1={0} y1={value} x2={100} y2={value} />
        </g>)}
        {framePoints.length >= 3 && <polygon className="calib-frame-poly" points={framePoints.map(p => `${p.x},${p.y}`).join(' ')} />}
        {residual && <line className="calib-residual" data-tone={residualTone}
          x1={residual.from.x} y1={residual.from.y} x2={residual.to.x} y2={residual.to.y} />}
        {predictedFourth && !outcome && taps.length === 3 && <g className="calib-marker predicted">
          <circle cx={predictedFourth.x} cy={predictedFourth.y} r={2.6} />
          <text x={predictedFourth.x} y={predictedFourth.y} className="calib-num" textAnchor="middle" dominantBaseline="central">4?</text>
        </g>}
        {taps.map((point, index) => <g key={index} className={'calib-marker' + (outcome?.kind === 'fail' && index === 3 ? ' bad' : '')}>
          <circle cx={point.x} cy={point.y} r={2.8} />
          <text x={point.x} y={point.y} className="calib-num" textAnchor="middle" dominantBaseline="central">{index + 1}</text>
          <title>{CORNER_STEPS[index].label}（第 {index + 1} 角）</title>
        </g>)}
      </svg>

      <div className="calib-legend">
        {CORNER_STEPS.map((corner, index) => <span key={corner.role} className={taps.length > index ? 'done' : ''}>{index + 1} {corner.short}</span>)}
        <span className="calib-tolerance">第四角偏差上限 {CALIBRATION_TOLERANCE} 格（课卡坐标）</span>
      </div>

      <div className="actions action-row calib-actions">
        <Button onClick={undo} disabled={taps.length === 0 || outcome !== null} data-testid="calib-undo">撤销上一角</Button>
        <Button onClick={reset} disabled={taps.length === 0} data-testid="calib-reset">重新点选</Button>
        <Button onClick={fillDemo} data-testid="calib-demo">填入本机示意角点</Button>
      </div>

      {outcome?.kind === 'success' && <div className="calib-result good" data-testid="calibration-success" role="status">
        <strong>校准通过，{stationCode(station)} 第 {outcome.calibration.version} 版已启用。</strong>
        <p>第四角偏差 {outcome.calibration.deviation.toFixed(1)} 格，未超过 {CALIBRATION_TOLERANCE} 格。校准触点不进实录；此后新落笔用新版，已经在画的那笔直到抬手都按原来的校准记。</p>
        <div className="actions"><Button primary onClick={onClose} data-testid="calibration-done">完成</Button></div>
      </div>}
      {outcome?.kind === 'fail' && <div className="calib-result warn" data-testid="calibration-failure" role="alert">
        <strong>校准失败：偏差超过课卡坐标 {CALIBRATION_TOLERANCE} 格。</strong>
        <p>{outcome.message}</p>
        <p>{active ? `${stationCode(station)}本机旧版（第 ${active.version} 版）仍为当前生效版本，本次点选不会覆盖它。` : `${stationCode(station)}本机此前没有校准版本，继续使用画板边框默认归一记录。`}</p>
        <div className="actions"><Button primary onClick={reset} data-testid="calibration-retry">重新点选四个角</Button></div>
      </div>}
      {saveError && <p className="feedback" role="alert">{saveError}</p>}
    </section>
  </div>
}
