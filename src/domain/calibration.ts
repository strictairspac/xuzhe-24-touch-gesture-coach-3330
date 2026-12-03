import type { Point } from './geometry'

/**
 * 本机练习区校准（三台训练屏安装方向不同，每台一套校准）。
 *
 * 坐标约定与全局一致：课卡坐标为 0–100，原点在课卡左上，x 向右、y 向下，
 * 一个单位即课卡坐标里的「一格」。采集面坐标同样按画板边框宽/高独立归一到 0–100，
 * 但不做夹取——划出练习区的点必须保留原值用于判废，而不是贴边。
 */

export type StationId = 'S1' | 'S2' | 'S3'

export const STATIONS: ReadonlyArray<{ id: StationId; code: string; name: string }> = [
  { id: 'S1', code: '一号台', name: '一号训练屏' },
  { id: 'S2', code: '二号台', name: '二号训练屏' },
  { id: 'S3', code: '三号台', name: '三号训练屏' },
]

export function stationById(id: string | undefined | null) {
  return STATIONS.find(station => station.id === id)
}

export function stationCode(id: string | undefined | null): string {
  return stationById(id)?.code ?? '本机台'
}

/** 从记录名称里的「一号台/二号台/三号台」前缀推断台号。 */
export function stationFromName(name: string): StationId | undefined {
  return STATIONS.find(station => name.includes(station.code))?.id
}

/** 采集面归一坐标（相对校准/采集画板边框，0–100）。 */
export type SurfacePoint = Point

export type CornerRole = 'TL' | 'TR' | 'BR' | 'BL'

/** 教练点角的固定引导顺序：课卡左上 → 右上 → 右下 → 左下。 */
export const CORNER_STEPS: ReadonlyArray<{
  role: CornerRole
  card: Point
  short: string
  label: string
  hint: string
}> = [
  { role: 'TL', card: { x: 0, y: 0 }, short: '左上', label: '课卡左上角', hint: '点按本机练习区上对应课卡左上角的实际角点' },
  { role: 'TR', card: { x: 100, y: 0 }, short: '右上', label: '课卡右上角', hint: '点按本机练习区上对应课卡右上角的实际角点' },
  { role: 'BR', card: { x: 100, y: 100 }, short: '右下', label: '课卡右下角', hint: '点按本机练习区上对应课卡右下角的实际角点' },
  { role: 'BL', card: { x: 0, y: 100 }, short: '左下', label: '课卡左下角', hint: '点按本机练习区上对应课卡左下角的实际角点' },
]

/** 第四角偏差上限：课卡坐标两格。偏差「超过」两格才算失败（<= 2 通过）。 */
export const CALIBRATION_TOLERANCE = 2

/**
 * 仿射变换（采集面 -> 课卡）：
 * card.x = a*s.x + b*s.y + c
 * card.y = d*s.x + e*s.y + f
 * 三个对应角点恰好确定一个仿射，第四角用于验偏差。
 */
export type Affine = { a: number; b: number; c: number; d: number; e: number; f: number }

export type Calibration = {
  id: string
  station: StationId
  /** 本机台号内单调递增的版本号；只有校准通过才会产生新版本并启用。 */
  version: number
  at: string
  tolerance: number
  /** 教练按引导顺序点下的四个角（采集面归一坐标）。这些是校准触点，不进实录。 */
  taps: SurfacePoint[]
  /** 前三角拟合出的仿射把第四角实际触点映回课卡后的位置。 */
  fourthMapped: Point
  /** 前三角补出的第四角预测位置（采集面）。 */
  predictedFourth: SurfacePoint
  /** 第四角偏差（课卡坐标格）。 */
  deviation: number
  /** 采集面 -> 课卡坐标的变换，落笔时按版本钉住。 */
  transform: Affine
}

export function round1(value: number): number {
  return Math.round(value * 10) / 10
}

export function applyAffine(transform: Affine, point: SurfacePoint | Point): Point {
  return {
    x: transform.a * point.x + transform.b * point.y + transform.c,
    y: transform.d * point.x + transform.e * point.y + transform.f,
  }
}

export function invertAffine(transform: Affine): Affine {
  const det = transform.a * transform.e - transform.b * transform.d
  if (Math.abs(det) < 1e-12) throw new Error('校准变换不可逆')
  const ia = transform.e / det
  const ib = -transform.b / det
  const id = -transform.d / det
  const ie = transform.a / det
  return {
    a: ia,
    b: ib,
    c: -(ia * transform.c + ib * transform.f),
    d: id,
    e: ie,
    f: -(id * transform.c + ie * transform.f),
  }
}

/** 课卡坐标 -> 采集面坐标（复核叠图把课卡参考/实录投回本机画面方向时使用）。 */
export function projectCardToSurface(transform: Affine, point: Point): SurfacePoint {
  return applyAffine(invertAffine(transform), point)
}

/** 落笔采样点按某一版校准换算成课卡坐标（保留一位小数，不夹取）。 */
export function toCardPoint(raw: SurfacePoint, frame?: Calibration): Point {
  const mapped = frame ? applyAffine(frame.transform, raw) : raw
  return { x: round1(mapped.x), y: round1(mapped.y) }
}

/** 课卡坐标 0–100 练习区判定；任何一点越界（含划出后又划回途中）整笔判废。 */
export function isInsideCardArea(point: Point): boolean {
  return point.x >= 0 && point.x <= 100 && point.y >= 0 && point.y <= 100
}

/** 三元一次方程组（部分主元高斯-约当消元），返回 [x,y,z] 系数或 null（退化）。 */
function solveLinear3(matrix: number[][]): { x: number; y: number; z: number } | null {
  const m = matrix.map(row => row.slice())
  for (let col = 0; col < 3; col++) {
    let pivot = col
    for (let row = col + 1; row < 3; row++) {
      if (Math.abs(m[row][col]) > Math.abs(m[pivot][col])) pivot = row
    }
    if (Math.abs(m[pivot][col]) < 1e-9) return null
    const swapped = m[col]
    m[col] = m[pivot]
    m[pivot] = swapped
    for (let row = 0; row < 3; row++) {
      if (row === col) continue
      const factor = m[row][col] / m[col][col]
      for (let k = col; k <= 3; k++) m[row][k] -= factor * m[col][k]
    }
  }
  return { x: m[0][3] / m[0][0], y: m[1][3] / m[1][1], z: m[2][3] / m[2][2] }
}

/** 用前三个角点（采集面）与对应课卡角拟合仿射；三点共线/重合时返回 null。 */
export function fitThreeCornerTransform(taps: SurfacePoint[]): Affine | null {
  if (taps.length < 3) return null
  const src = [taps[0], taps[1], taps[2]]
  const dst = [CORNER_STEPS[0].card, CORNER_STEPS[1].card, CORNER_STEPS[2].card]
  const solveAxis = (axis: 'x' | 'y') => solveLinear3([
    [src[0].x, src[0].y, 1, dst[0][axis]],
    [src[1].x, src[1].y, 1, dst[1][axis]],
    [src[2].x, src[2].y, 1, dst[2][axis]],
  ])
  const cx = solveAxis('x')
  const cy = solveAxis('y')
  if (!cx || !cy) return null
  return { a: cx.x, b: cx.y, c: cx.z, d: cy.x, e: cy.y, f: cy.z }
}

export type CalibrationFit =
  | { ok: true; calibration: Calibration }
  | { ok: false; deviation: number | null; error: string }

/**
 * 完成一次四角校准判定。
 * 前三角标定练习区；第四角映回课卡与 (0,100) 的距离即偏差。
 * 偏差 > 2 格判失败（调用方不得覆盖本机旧版）；否则产出可启用的新版本。
 */
export function fitCalibration(
  input: SurfacePoint[],
  station: StationId,
  version: number,
  at: string,
  id: string = crypto.randomUUID(),
): CalibrationFit {
  if (input.length !== CORNER_STEPS.length) {
    return { ok: false, deviation: null, error: '需要依次点满四个角后才能验偏差。' }
  }
  const taps = input.map(point => ({ x: point.x, y: point.y }))
  const transform = fitThreeCornerTransform(taps)
  if (!transform) {
    return { ok: false, deviation: null, error: '前三个角点共线或过于接近，无法标定本机练习区，请重新点选三个角。' }
  }
  const expectedFourth = CORNER_STEPS[3].card
  const fourthMapped = applyAffine(transform, taps[3])
  const deviation = Math.hypot(fourthMapped.x - expectedFourth.x, fourthMapped.y - expectedFourth.y)
  if (!Number.isFinite(deviation)) {
    return { ok: false, deviation: null, error: '校准计算异常，请重新点选四个角。' }
  }
  if (deviation > CALIBRATION_TOLERANCE + 1e-9) {
    return {
      ok: false,
      deviation,
      error: `第四角偏差 ${deviation.toFixed(1)} 格，超过课卡坐标 ${CALIBRATION_TOLERANCE} 格，校准失败，保留本机旧版。`,
    }
  }
  const predictedFourth = projectCardToSurface(transform, expectedFourth)
  return {
    ok: true,
    calibration: {
      id,
      station,
      version,
      at,
      tolerance: CALIBRATION_TOLERANCE,
      taps,
      fourthMapped: { x: round1(fourthMapped.x), y: round1(fourthMapped.y) },
      predictedFourth: { x: round1(predictedFourth.x), y: round1(predictedFourth.y) },
      deviation: round1(deviation),
      transform,
    },
  }
}

/**
 * 三台屏安装方向不同的示意角点（按 TL/TR/BR/BL 引导顺序，均为仿射一致的矩形）。
 * 供离线演示与快速自检使用；真实校准由教练点实际角点得到。
 */
export function demoCornerTaps(station: StationId): SurfacePoint[] {
  switch (station) {
    case 'S2':
      // 二号台：约 -20° 倾斜的安装方向
      return [{ x: 50, y: 8 }, { x: 90, y: 40 }, { x: 62, y: 92 }, { x: 22, y: 60 }]
    case 'S3':
      // 三号台：接近 90° 旋转的竖屏安装方向
      return [{ x: 88, y: 12 }, { x: 86, y: 88 }, { x: 14, y: 90 }, { x: 16, y: 14 }]
    case 'S1':
    default:
      // 一号台：近正向、略有错位
      return [{ x: 12, y: 14 }, { x: 88, y: 12 }, { x: 86, y: 88 }, { x: 10, y: 90 }]
  }
}
