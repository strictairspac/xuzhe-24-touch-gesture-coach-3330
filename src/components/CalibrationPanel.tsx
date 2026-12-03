import { useState } from 'react'
import { useWorkspace, workspace } from '../store'
import { Button, StatusPill } from '../library'
import { rowTime } from '../core/workspace'
import { STATIONS, stationCode, type StationId } from '../domain/calibration'
import CalibrationDialog from './CalibrationDialog'

const RULES = [
  '三台训练屏安装方向不同：教练先点三个角标定本机练习区，再点第四角验偏差。',
  '偏差超过课卡坐标两格算校准失败，保留本机旧版；校准触点不进实录。',
  '启用后新落笔用新版；已经在画的那笔直到抬手都按原来的校准记。',
  '手指划出练习区又划回来也得重录，不能贴边判分。',
  '复核页面按录制时的校准叠图；没校准过的旧实录照常查看。',
]

export default function CalibrationPanel() {
  const { role, station, calibrations } = useWorkspace()
  const [open, setOpen] = useState(false)
  const editable = role === 'operator'
  const current = calibrations[station]

  return <section className="panel calibration-panel" data-testid="calibration-panel" aria-labelledby="calib-heading">
    <div className="calib-head">
      <div>
        <h2 id="calib-heading">本机练习区校准</h2>
        <p>三台训练屏安装方向不同，每台屏各自标定、各自保留版本。校准只改变触点到课卡坐标的换算，校准点本身不会写进任何实录。</p>
      </div>
      <StatusPill tone={current ? 'good' : 'neutral'} data-testid="calib-pill">
        {current ? `已校准 · v${current.version}` : '未校准'}
      </StatusPill>
    </div>

    <div className="calib-controls">
      <label className="field calib-station-field">
        <span>当前台号（本机）</span>
        <select data-testid="station-select" value={station} disabled={!editable}
          onChange={event => workspace.setStation(event.target.value as StationId)}>
          {STATIONS.map(item => <option key={item.id} value={item.id}>{item.code} · {item.name}</option>)}
        </select>
      </label>
      <p className="calib-status-text" data-testid="calib-status">
        {current
          ? <>当前生效：<strong>{stationCode(station)}第 {current.version} 版</strong>，第四角偏差 {current.deviation.toFixed(1)} 格（上限 2 格），{rowTime(current.at)} 启用。校准失败的新点选不会覆盖此版本。</>
          : <>{stationCode(station)}尚未校准：新笔录按画板边框默认归一记录。若本机安装方向与课卡不一致，请先完成四角校准。</>}
      </p>
      <Button primary disabled={!editable} data-testid="open-calibration" onClick={() => setOpen(true)}>
        {current ? '重新校准本机练习区' : '开始校准（点三个角＋验第四角）'}
      </Button>
    </div>

    <ul className="calib-rules" aria-label="校准规则">
      {RULES.map(rule => <li key={rule}>{rule}</li>)}
    </ul>
    {!editable && <p className="feedback">切换到「录入员」身份后才能执行本机校准。</p>}

    {open && <CalibrationDialog station={station} onClose={() => setOpen(false)} />}
  </section>
}
