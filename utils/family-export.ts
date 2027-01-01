/**
 * 族谱长图数据排版、纯文本世系谱与 JSON 备份生成工具
 */
import type { FamilyMember } from '@/api/family'
import { flattenFamilyTree } from '@/utils/family-insights'

export interface PosterGenRow {
  generation: number
  label: string
  members: Array<{
    name: string
    relation: string
    gender: number
    parentName: string
    birthYear: string
    isDeceased: boolean
  }>
}

export function buildPosterRows(tree: FamilyMember[]): {
  rows: PosterGenRow[]
  totalMembers: number
  generationCount: number
} {
  const flat = flattenFamilyTree(tree)
  const nameById: Record<string, string> = {}
  flat.forEach((m) => {
    if (m._id) nameById[m._id] = m.name
  })

  const grouped: Record<number, FamilyMember[]> = {}
  flat.forEach((m) => {
    const gen = m.generation || 1
    if (!grouped[gen]) grouped[gen] = []
    grouped[gen].push(m)
  })

  const gens = Object.keys(grouped).map(Number).sort((a, b) => a - b)
  const rows: PosterGenRow[] = gens.map((gen) => ({
    generation: gen,
    label: `第 ${gen} 代`,
    members: grouped[gen].map((m) => ({
      name: m.name || '未命名',
      relation: m.relation || '',
      gender: m.gender || 0,
      parentName: m.parentId && nameById[m.parentId] ? nameById[m.parentId] : '',
      birthYear: m.birthday ? String(m.birthday).slice(0, 4) : '',
      isDeceased: !!(m.deathDate || m.graveAddress || m.graveLocation)
    }))
  }))

  return {
    rows,
    totalMembers: flat.length,
    generationCount: gens.length
  }
}

export function buildAsciiFamilyTree(familyName: string, tree: FamilyMember[]): string {
  const lines: string[] = [
    `🌳 《${familyName || '我的家族'}》世系族谱`,
    `生成日期：${formatDateYmd(new Date())}`,
    '────────────────────────'
  ]

  const walk = (nodes: FamilyMember[], prefix: string) => {
    nodes.forEach((node, idx) => {
      const isLast = idx === nodes.length - 1
      const branch = prefix ? (isLast ? '└─ ' : '├─ ') : '● '
      const tags: string[] = [`第${node.generation || 1}代`]
      if (node.relation) tags.push(node.relation)
      if (node.birthday) tags.push(`${String(node.birthday).slice(0, 4)}生`)
      lines.push(`${prefix}${branch}${node.name}（${tags.join(' · ')}）`)
      if (node.children && node.children.length) {
        const nextPrefix = prefix ? prefix + (isLast ? '   ' : '│  ') : '  '
        walk(node.children, nextPrefix)
      }
    })
  }

  walk(tree || [], '')
  lines.push('────────────────────────')
  lines.push('由「家族树 Family Tree」导出')
  return lines.join('\n')
}

export function buildBackupJson(meta: {
  familyId: string
  familyName: string
  inviteCode?: string
}, tree: FamilyMember[]): string {
  const flatMembers = flattenFamilyTree(tree)
  const payload = {
    schemaVersion: 1,
    appVersion: '1.1.0',
    exportedAt: new Date().toISOString(),
    family: {
      familyId: meta.familyId,
      familyName: meta.familyName,
      inviteCode: meta.inviteCode || '',
      memberCount: flatMembers.length
    },
    members: flatMembers.map((m) => ({
      _id: m._id,
      name: m.name,
      generation: m.generation,
      relation: m.relation || '',
      gender: m.gender || 0,
      parentId: m.parentId || '',
      birthday: m.birthday || '',
      deathDate: m.deathDate || '',
      phone: m.phone || '',
      wechat: m.wechat || '',
      homeAddress: m.homeAddress || '',
      graveAddress: m.graveAddress || '',
      graveLocation: m.graveLocation || null,
      remark: m.remark || '',
      role: m.role || 'member'
    }))
  }
  return JSON.stringify(payload, null, 2)
}

export function formatDateYmd(d = new Date()): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}
