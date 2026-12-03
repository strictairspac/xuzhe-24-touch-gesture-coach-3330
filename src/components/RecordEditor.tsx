import { useEffect, useRef, useState } from 'react'
import { fields } from '../domain/records'
import type { Item } from '../core/types'
import { Button } from '../library'
import TracePad from './TracePad'
import FieldInput from './FieldInput'
import { useWorkspace } from '../store'
import { STATIONS, stationCode, stationFromName, type Calibration, type StationId } from '../domain/calibration'

type Props = { source: Item; onSave: (item: Item) => string; onRemove: (id: string) => string; onClose: () => void }
export default function RecordEditor({ source, onSave, onRemove, onClose }: Props) {
  const { station: currentStation, calibrations } = useWorkspace()
  const [item, setItem] = useState(() => ({ ...source, values: { ...source.values } }))
  const [stationId, setStationId] = useState<StationId>(() => source.station ?? stationFromName(source.name) ?? currentStation)
  const [confirm, setConfirm] = useState(false)
  const [error, setError] = useState('')
  const dialog = useRef<HTMLDivElement>(null)
  const frame = calibrations[stationId]
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    dialog.current?.querySelector('input')?.focus()
    return () => previous?.focus()
  }, [])
  function finish(message: string) {
    if (message) setError(message)
    else onClose()
  }
  function handleRecord(trace: string, pinnedFrame?: Calibration) {
    // 台号与校准快照取本笔落笔时钉住的版本；未校准台号则不带校准快照（旧实录同款默认坐标）。
    setItem(previous => ({
      ...previous,
      station: pinnedFrame?.station ?? stationId,
      calibration: pinnedFrame ?? undefined,
      values: { ...previous.values, trace },
    }))
  }
  return <div className="edit-layer" onKeyDown={event => { if (event.key === 'Escape') onClose() }}>
    <section className="edit-sheet" role="dialog" aria-modal="true" aria-labelledby="editor-heading" ref={dialog}>
      <div className="editor-title"><h2 id="editor-heading">{source.id ? '编辑记录' : '新增记录'}</h2><Button onClick={onClose}>关闭</Button></div>
      <form className="form-grid" noValidate onSubmit={event => { event.preventDefault(); finish(onSave(item)) }}>
        <label className="field"><span>记录名称</span><input value={item.name} onChange={event => setItem({ ...item, name: event.target.value })} /></label>
        <label className="field"><span>记录分组</span><input value={item.group} onChange={event => setItem({ ...item, group: event.target.value })} /></label>
        <div className="form-grid compact">{fields.map(field => <FieldInput key={field.key} field={field} value={item.values[field.key] ?? ''}
          onValue={value => setItem(previous => ({ ...previous, values: { ...previous.values, [field.key]: value } }))} />)}</div>
        <label className="field"><span>录制台号</span>
          <select data-testid="record-station-select" value={stationId} onChange={event => setStationId(event.target.value as StationId)}>
            {STATIONS.map(station => <option key={station.id} value={station.id}>{station.code} · {station.name}</option>)}
          </select>
        </label>
        <p className="calib-status-line" data-testid="editor-calib-status">
          {frame
            ? <>本笔按 <strong>{stationCode(stationId)}校准第 {frame.version} 版</strong> 记坐标（第四角偏差 {frame.deviation.toFixed(1)} 格）。校准中途启用新版时，正在画的那笔仍按落笔版本到抬手。</>
            : <>{stationCode(stationId)}尚未校准，本笔按画板边框默认归一记录；可关闭编辑，在实录画板页顶部完成本机四角校准。</>}
        </p>
        <TracePad gesture={String(item.values.gesture)} value={String(item.values.trace ?? '')} calibration={frame} onRecord={handleRecord} />
        <label className="field"><span>备注</span><textarea rows={2} value={item.note} onChange={event => setItem({ ...item, note: event.target.value })} /></label>
        {error && <p role="alert" className="feedback">{error}</p>}
        <div className="actions action-row"><Button primary type="submit">保存记录</Button>
          {source.id && <Button onClick={() => confirm ? finish(onRemove(item.id)) : setConfirm(true)}>{confirm ? '确认删除' : '删除记录'}</Button>}
        </div>
      </form>
    </section>
  </div>
}
