/**
 * 家族统计看板与生日 / 追思提醒计算工具（零外部依赖，跨端通用）
 */
import type { FamilyMember } from '@/api/family'

export interface ReminderItem {
  memberId: string
  name: string
  relation: string
  type: 'birthday' | 'memorial' | 'qingming'
  dateStr: string
  daysUntil: number
  ageOrYears?: number
  label: string
}

export interface FamilyInsights {
  totalMembers: number
  generationCount: number
  maleCount: number
  femaleCount: number
  unknownGenderCount: number
  claimedCount: number
  graveCount: number
  deceasedCount: number
  oldestLiving?: { id: string; name: string; age: number; zodiac: string }
  youngestLiving?: { id: string; name: string; age: number; zodiac: string }
  reminders: ReminderItem[]
}

const ZODIAC_ANIMALS = ['鼠', '牛', '虎', '兔', '龙', '蛇', '马', '羊', '猴', '鸡', '狗', '猪']

export function parseYmd(dateStr?: string | null): { y: number; m: number; d: number } | null {
  if (!dateStr || typeof dateStr !== 'string') return null
  const m = dateStr.trim().match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/)
  if (!m) return null
  const y = Number(m[1])
  const month = Number(m[2])
  const day = Number(m[3])
  if (month < 1 || month > 12 || day < 1 || day > 31) return null
  return { y, m: month, d: day }
}

export function getChineseZodiac(dateStr?: string | null): string {
  const parsed = parseYmd(dateStr)
  if (!parsed) return ''
  const idx = ((parsed.y - 1900) % 12 + 12) % 12
  return ZODIAC_ANIMALS[idx] || ''
}

export function calcAge(birthday?: string | null, deathDate?: string | null, now = new Date()): number | null {
  const b = parseYmd(birthday)
  if (!b) return null
  const end = parseYmd(deathDate)
  const endY = end ? end.y : now.getFullYear()
  const endM = end ? end.m : now.getMonth() + 1
  const endD = end ? end.d : now.getDate()
  let age = endY - b.y
  if (endM < b.m || (endM === b.m && endD < b.d)) {
    age -= 1
  }
  return age >= 0 ? age : null
}

function calcDaysUntilMonthDay(month: number, day: number, now = new Date()): number {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  let target = new Date(now.getFullYear(), month - 1, day)
  if (target.getTime() < today.getTime()) {
    target = new Date(now.getFullYear() + 1, month - 1, day)
  }
  return Math.round((target.getTime() - today.getTime()) / 86400000)
}

export function flattenFamilyTree(tree: FamilyMember[]): FamilyMember[] {
  const list: FamilyMember[] = []
  const seen = new Set<string>()
  const walk = (nodes: FamilyMember[]) => {
    for (const n of nodes || []) {
      if (!n) continue
      const key = n._id || `${n.name}-${n.generation}`
      if (!seen.has(key)) {
        seen.add(key)
        list.push(n)
      }
      if (n.children && n.children.length) walk(n.children)
    }
  }
  walk(tree)
  return list
}

export function computeFamilyInsights(tree: FamilyMember[], now = new Date()): FamilyInsights {
  const members = flattenFamilyTree(tree)
  const genSet = new Set<number>()
  let maleCount = 0
  let femaleCount = 0
  let unknownGenderCount = 0
  let claimedCount = 0
  let graveCount = 0
  let deceasedCount = 0

  let oldestLiving: FamilyInsights['oldestLiving']
  let youngestLiving: FamilyInsights['youngestLiving']
  const reminders: ReminderItem[] = []

  const isQingmingWindow = (() => {
    const mm = now.getMonth() + 1
    const dd = now.getDate()
    return (mm === 3 && dd >= 20) || (mm === 4 && dd <= 10)
  })()

  for (const m of members) {
    genSet.add(m.generation || 1)
    if (m.gender === 1) maleCount += 1
    else if (m.gender === 2) femaleCount += 1
    else unknownGenderCount += 1

    if (m.userId) claimedCount += 1

    const hasGrave = !!(m.graveAddress || m.graveLocation)
    if (hasGrave) graveCount += 1

    const isDeceased = !!(m.deathDate || hasGrave)
    if (isDeceased) deceasedCount += 1

    // 在世成员年龄统计与生日提醒
    if (!isDeceased && m.birthday) {
      const b = parseYmd(m.birthday)
      const age = calcAge(m.birthday, null, now)
      if (age !== null && m._id) {
        const zodiac = getChineseZodiac(m.birthday)
        if (!oldestLiving || age > oldestLiving.age) {
          oldestLiving = { id: m._id, name: m.name, age, zodiac }
        }
        if (!youngestLiving || age < youngestLiving.age) {
          youngestLiving = { id: m._id, name: m.name, age, zodiac }
        }
      }
      if (b && m._id) {
        const days = calcDaysUntilMonthDay(b.m, b.d, now)
        if (days <= 30) {
          const upcomingAge = age !== null ? (days === 0 ? age : age + 1) : undefined
          reminders.push({
            memberId: m._id,
            name: m.name,
            relation: m.relation || '家人',
            type: 'birthday',
            dateStr: `${b.m}月${b.d}日`,
            daysUntil: days,
            ageOrYears: upcomingAge,
            label:
              days === 0
                ? `🎂 今天是 ${m.name} 的生日${upcomingAge ? `（${upcomingAge}岁）` : ''}！记得送上祝福`
                : `🎂 ${days}天后（${b.m}月${b.d}日）是 ${m.name} 的生日${upcomingAge ? `（满${upcomingAge}岁）` : ''}`
          })
        }
      }
    }

    // 忌日 / 追思日提醒
    if (m.deathDate && m._id) {
      const d = parseYmd(m.deathDate)
      if (d) {
        const days = calcDaysUntilMonthDay(d.m, d.d, now)
        if (days <= 30) {
          const years = Math.max(1, now.getFullYear() - d.y + (days === 0 ? 0 : 0))
          reminders.push({
            memberId: m._id,
            name: m.name,
            relation: m.relation || '先人',
            type: 'memorial',
            dateStr: `${d.m}月${d.d}日`,
            daysUntil: days,
            ageOrYears: years,
            label:
              days === 0
                ? `🕯️ 今日是 ${m.name} 追思日（${d.m}月${d.d}日），慎终追远`
                : `🕯️ ${days}天后（${d.m}月${d.d}日）是 ${m.name} 追思日`
          })
        }
      }
    } else if (isQingmingWindow && hasGrave && m._id) {
      reminders.push({
        memberId: m._id,
        name: m.name,
        relation: m.relation || '先人',
        type: 'qingming',
        dateStr: '清明节',
        daysUntil: 5,
        label: `🌿 清明将至，可点此查看 ${m.name} 坟位一键导航`
      })
    }
  }

  reminders.sort((a, b) => a.daysUntil - b.daysUntil)

  return {
    totalMembers: members.length,
    generationCount: genSet.size,
    maleCount,
    femaleCount,
    unknownGenderCount,
    claimedCount,
    graveCount,
    deceasedCount,
    oldestLiving,
    youngestLiving,
    reminders
  }
}
