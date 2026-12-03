import type { CalibOverlayLayer } from '../core/types'
import { rowTime } from '../core/workspace'

const pointList = (points: [number, number][]) => points.map(point => point.join(',')).join(' ')

/**
 * 复核页的「录制时校准叠图」：把课卡参考轨迹与实录轨迹都投回该实录落笔时
 * 钉住的本机校准采集面方向，并画出当时的四角标定框与第四角偏差连线。
 * 旧实录没有 calibrationOverlays 数据，不会渲染本组件，主叠图照常显示。
 */
export default function CalibOverlayDiagram({ layer }: { layer: CalibOverlayLayer }) {
  return <figure className="calib-overlay-card" data-testid="calibration-overlay"
    data-item={layer.itemId} data-station={layer.stationLabel} data-version={layer.version}>
    <figcaption>
      <span>{layer.stationLabel} · 录制校准 v{layer.version}</span>
      <span className="calib-overlay-dev" data-tone={layer.deviation <= 2 ? 'good' : 'warn'}>第四角偏差 {layer.deviation.toFixed(1)} 格</span>
    </figcaption>
    <svg className="plot-diagram calib-overlay-svg" viewBox="0 0 100 100" preserveAspectRatio="none"
      role="img" aria-label={`${layer.label} 按录制时校准的叠图`}>
      <polygon className="calib-frame-poly" points={pointList(layer.frame)} />
      <polyline points={pointList(layer.reference)} data-tone="neutral" />
      <polyline points={pointList(layer.trace)} data-tone={layer.ok ? 'good' : 'warn'} />
      {layer.predictedFourth && layer.actualFourth && <line className="calib-residual"
        data-tone={layer.deviation <= 2 ? 'good' : 'warn'}
        x1={layer.predictedFourth[0]} y1={layer.predictedFourth[1]}
        x2={layer.actualFourth[0]} y2={layer.actualFourth[1]} />}
      {layer.frame.map((point, index) => <g key={index} className="calib-marker">
        <circle cx={point[0]} cy={point[1]} r={2.6} />
        <text x={point[0]} y={point[1]} className="calib-num" textAnchor="middle" dominantBaseline="central">{index + 1}</text>
      </g>)}
    </svg>
    <p className="calib-overlay-caption" title={rowTime(layer.at)}>{layer.label} · {rowTime(layer.at)}</p>
  </figure>
}
