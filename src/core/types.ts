import type { Calibration, StationId } from '../domain/calibration'

export type InputValue = string | number
export type Field = { key: string; label: string; type: 'number' | 'text' | 'select'; unit?: string; min?: number; max?: number; step?: number; options?: string[] }
export type Item = {
  id: string
  name: string
  group: string
  /** 录制所属训练屏台号（一号台/二号台/三号台）。 */
  station?: StationId
  /** 落笔时钉住的本机校准版本快照；旧实录没有该字段，按默认坐标照常查看。 */
  calibration?: Calibration
  values: Record<string, InputValue>
  note: string
}
export type Scenario = { name: string; description: string; values: Record<string, InputValue> }
export type Tone = 'good' | 'warn' | 'neutral'
export type Finding = { id: string; title: string; detail: string; value: string; tone: Tone }
export type Metric = { label: string; value: string; detail: string }
export type Mark = { label: string; value: number; limit?: number; group?: string }
export type PlotBlock = { x: number; y: number; width: number; height: number; label?: string; tone?: Tone }
export type PlotPath = { points: [number, number][]; tone?: Tone }
export type PlotLayout = { width: number; height: number; blocks?: PlotBlock[]; paths?: PlotPath[] }
/** 复核页「按录制时的校准叠图」的一层：全部几何都已投影到该实录落笔时的采集面方向。 */
export type CalibOverlayLayer = {
  itemId: string
  label: string
  stationLabel: string
  version: number
  deviation: number
  at: string
  /** 教练点下的四个校准角（采集面，顺序 TL/TR/BR/BL）。 */
  frame: [number, number][]
  predictedFourth?: [number, number]
  actualFourth?: [number, number]
  /** 课卡参考轨迹经录制时校准投回采集面。 */
  reference: [number, number][]
  /** 实录重采样轨迹经录制时校准投回采集面。 */
  trace: [number, number][]
  ok: boolean
}
export type Plot = { title: string; unit: string; marks: Mark[]; variant: 'bars' | 'line' | 'range' | 'matrix' | 'stack'; layout?: PlotLayout; calibrationOverlays?: CalibOverlayLayer[] }
export type Result = { headline: string; summary: string; metrics: Metric[]; findings: Finding[]; plot: Plot }
export type Parameters = Record<string, InputValue>

export type Role = 'operator' | 'reviewer' | 'reader'
export type Snapshot = { id: string; at: string; scenario: string; parameters: Parameters; inputs: string[]; result: Result }
export type Handoff = { runId: string; at: string; note: string }
export type State = {
  items: Item[]
  runs: Snapshot[]
  handoffs: Handoff[]
  role: Role
  /** 校准面板当前选中的本机台号。 */
  station: StationId
  /** 每台当前生效的校准版本；只有校准通过才写入，失败时旧版原样保留。 */
  calibrations: Partial<Record<StationId, Calibration>>
}
