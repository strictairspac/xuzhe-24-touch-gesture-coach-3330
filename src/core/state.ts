import { fields, seedRecords } from '../domain/records'
import { controls } from '../domain/controls'
import { readState, writeState } from './storage'
import { evaluate } from '../domain/analysis'
import { validateFields } from './validation'
import type { Calibration, StationId } from '../domain/calibration'
import type { Item, Parameters, Role, Snapshot, State } from './types'

function initialState(): State {
  return {
    items: structuredClone(seedRecords),
    runs: [],
    handoffs: [],
    role: 'operator',
    station: 'S1',
    calibrations: {},
  }
}

/** 兼容校准功能上线前写入的浏览器状态：补齐台号与校准表。 */
function normalize(state: State): State {
  return {
    ...state,
    station: state.station ?? 'S1',
    calibrations: state.calibrations ?? {},
  }
}

export function createWorkspace() {
  let current: State = normalize(readState() ?? initialState())
  const observers = new Set<() => void>()

  function commit(next: State) {
    const error = writeState(next)
    if (!error) {
      current = next
      for (const refresh of observers) refresh()
    }
    return error
  }

  return {
    state: () => current,
    subscribe(refresh: () => void) {
      observers.add(refresh)
      return () => { observers.delete(refresh) }
    },
    role(role: Role) { return commit({ ...current, role }) },
    setStation(station: StationId) {
      if (current.role !== 'operator') return '切换本机台号需要录入员身份。'
      return commit({ ...current, station })
    },
    /**
     * 仅在校准判定通过后调用：写入该台的新版本并设为当前台号。
     * 校准失败的尝试根本不会走到这里，本机旧版原样保留。
     */
    saveCalibration(calibration: Calibration) {
      if (current.role !== 'operator') return '当前身份仅可查看校准结果。'
      return commit({
        ...current,
        station: calibration.station,
        calibrations: { ...current.calibrations, [calibration.station]: calibration },
      })
    },
    save(source: Item) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      const item = { ...source, name: source.name.trim(), group: source.group.trim(), values: { ...source.values } }
      if (!item.name || !item.group) return '请填写记录名称和分组。'
      const error = validateFields(fields, item.values)
      if (error) return error
      if (!item.id) return commit({ ...current, items: [...current.items, { ...item, id: crypto.randomUUID() }] })
      return commit({ ...current, items: current.items.map(existing => existing.id === item.id ? item : existing) })
    },
    remove(id: string) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      return commit({ ...current, items: current.items.filter(item => item.id !== id) })
    },
    run(parameters: Parameters, scenario: string, selected: string[]) {
      if (current.role === 'reader') return '访客仅可查看已有结论。'
      const items = current.items.filter(item => selected.includes(item.id))
      if (!items.length) return '请至少选择一条记录。'
      const error = validateFields(controls, parameters)
      if (error) return error
      try {
        const run: Snapshot = {
          id: crypto.randomUUID(),
          at: new Date().toISOString(),
          scenario,
          parameters: { ...parameters },
          inputs: items.map(item => item.name + ' · ' + item.id),
          result: evaluate(items, parameters),
        }
        return commit({ ...current, runs: [run, ...current.runs] })
      } catch {
        return '演算未完成，请检查当前输入和参数。'
      }
    },
    sign(runId: string, note: string) {
      if (current.role !== 'reviewer') return '请切换到复核员后签发。'
      if (!note.trim()) return '请填写交接说明。'
      if (!current.runs.some(run => run.id === runId)) return '这份演算记录已经不存在。'
      if (current.handoffs.some(handoff => handoff.runId === runId)) return '这份记录已签发。'
      const handoffs = [{ runId, at: new Date().toISOString(), note: note.trim() }, ...current.handoffs]
      return commit({ ...current, handoffs })
    },
  }
}

export const workspace = createWorkspace()
