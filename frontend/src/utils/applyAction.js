/**
 * 把一个 parse 结果（上传 PDF / JPG / 自然语言 / chat 指令）叠加到当前行程上。
 *
 * - 指令类 result（type==='expense' / 'change_category' / 'accommodation' /
 *   'remove_expense' / 'rename'）→ 基于 base 做定向修改。
 * - 完整行程类 result（含 trip 或非空 legs）→ 覆盖 base，但以「保留 base 中
 *   已有非空值、仅用 result 里有内容的字段替换」为准。这样「PDF 先传，JPG 后
 *   覆盖」时，JPG 里 expenses=[] 不会把 PDF 已解析的费用清单冲掉；同时
 *   JPG 里 day.transport=[] 也不会把 PDF 在同一日期写入的航班记录冲掉。
 *
 * 返回新对象，不修改 base。
 */

const hasContent = (v) => {
  if (v === null || v === undefined) return false
  if (Array.isArray(v)) return v.length > 0
  if (typeof v === 'string') return v.trim().length > 0
  if (typeof v === 'object') return Object.keys(v).length > 0
  return true
}

/** 浅层保留合并：base 为底，result 中有内容的键覆盖到 base 上。 */
const mergePreservingEmpty = (base, result) => {
  const out = { ...(base || {}) }
  for (const key of Object.keys(result || {})) {
    if (hasContent(result[key])) out[key] = result[key]
  }
  return out
}

/**
 * 深度 legs 合并：以 result（本次完整导入）的城市/leg 结构为主，
 * 对同日期的 day 做逐字段合并。这样重新导入能够纠正旧数据中已经保存成
 * 错误城市（而非「待确认」）的 leg；同时 result 的空字段不会清掉已有航班等数据。
 * 没有 date 字段时无法安全关联，直接保留本次导入的 day。
 *
 * 设计原则：完整导入优先修正行程地理结构；同日期里本次导入缺失的字段，
 * 例如图片没有识别到的航班，继续保留已有值。
 */
const mergeLegsDeep = (baseLegs, resultLegs) => {
  const baseDayByDate = {}
  for (const leg of baseLegs || []) {
    for (const day of leg.days || []) {
      if (!day.date) continue
      // 同一天多 leg 时优先使用同城记录；无同城记录时才使用日期兜底。
      if (!baseDayByDate[day.date]) baseDayByDate[day.date] = []
      baseDayByDate[day.date].push({ leg, day })
    }
  }

  return (resultLegs || []).map((leg) => ({
    ...leg,
    days: (leg.days || []).map((resultDay) => {
      const candidates = baseDayByDate[resultDay.date] || []
      const exact = candidates.find(({ leg: baseLeg }) => baseLeg.city === leg.city)
      const baseDay = (exact || (candidates.length === 1 ? candidates[0] : null))?.day
      return baseDay
        ? mergePreservingEmpty(baseDay, resultDay)
        : resultDay
    }),
  }))
}

export function applyAction(base, result) {
  if (result.type === 'expense' && base) {
    return {
      ...base,
      expenses: [...(base.expenses || []), ...(result.expenses || [])],
    }
  }
  if (result.type === 'change_category' && base) {
    const name = result.item_name || ''
    const target = result.target_category || '住宿'
    return {
      ...base,
      expenses: (base.expenses || []).map((exp) => {
        const desc = exp.description || ''
        if (name && desc.includes(name)) {
          return { ...exp, category: target }
        }
        return exp
      }),
    }
  }
  if (result.type === 'accommodation' && base) {
    const name = result.accommodation || ''
    const target = result.target_category || '住宿'
    return {
      ...base,
      expenses: (base.expenses || []).map((exp) => {
        const desc = exp.description || ''
        if (name && desc.includes(name)) {
          return { ...exp, category: target }
        }
        return exp
      }),
    }
  }
  if (result.type === 'remove_expense' && base) {
    const desc = result.description || ''
    return {
      ...base,
      expenses: (base.expenses || []).filter(
        (exp) => !desc || !(exp.description || '').includes(desc),
      ),
    }
  }
  if (result.type === 'rename' && base) {
    const { old_name, new_name } = result
    return {
      ...base,
      legs: (base.legs || []).map((leg) => ({
        ...leg,
        days: (leg.days || []).map((day) => ({
          ...day,
          activities: (day.activities || []).map((a) =>
            a === old_name ? new_name : a,
          ),
          accommodation:
            day.accommodation === old_name ? new_name : day.accommodation,
        })),
      })),
    }
  }
  if (result.trip || (result.legs && result.legs.length > 0)) {
    if (!base) return result
    const merged = mergePreservingEmpty(base, result)
    // 对 legs 做逐日深度合并：result 的城市结构优先，但每天的空字段不覆盖 base 的非空字段
    if (base.legs && base.legs.length > 0 && merged.legs && merged.legs.length > 0) {
      merged.legs = mergeLegsDeep(base.legs, merged.legs)
    }
    return merged
  }
  return base || result
}
