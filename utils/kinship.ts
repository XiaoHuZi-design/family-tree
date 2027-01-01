/**
 * 亲属关系与辈分自动计算工具
 */

export interface RelationOption {
  label: string
  offset: number // 相对参照人的辈分偏移：负=长辈，0=同辈，正=晚辈
  gender?: number // 默认推断性别：1男 2女
  group: string
}

export const RELATION_OPTIONS: RelationOption[] = [
  // 父辈 (-1)
  { label: '父亲', offset: -1, gender: 1, group: '长辈' },
  { label: '母亲', offset: -1, gender: 2, group: '长辈' },
  { label: '伯父', offset: -1, gender: 1, group: '长辈' },
  { label: '伯母', offset: -1, gender: 2, group: '长辈' },
  { label: '叔叔', offset: -1, gender: 1, group: '长辈' },
  { label: '婶婶', offset: -1, gender: 2, group: '长辈' },
  { label: '姑姑', offset: -1, gender: 2, group: '长辈' },
  { label: '姑父', offset: -1, gender: 1, group: '长辈' },
  { label: '舅舅', offset: -1, gender: 1, group: '长辈' },
  { label: '舅妈', offset: -1, gender: 2, group: '长辈' },
  { label: '阿姨', offset: -1, gender: 2, group: '长辈' },
  { label: '姨父', offset: -1, gender: 1, group: '长辈' },
  { label: '岳父', offset: -1, gender: 1, group: '长辈' },
  { label: '岳母', offset: -1, gender: 2, group: '长辈' },
  { label: '公公', offset: -1, gender: 1, group: '长辈' },
  { label: '婆婆', offset: -1, gender: 2, group: '长辈' },
  // 祖辈 (-2)
  { label: '爷爷', offset: -2, gender: 1, group: '祖辈' },
  { label: '奶奶', offset: -2, gender: 2, group: '祖辈' },
  { label: '外公', offset: -2, gender: 1, group: '祖辈' },
  { label: '外婆', offset: -2, gender: 2, group: '祖辈' },
  // 曾祖辈 (-3)
  { label: '太爷爷', offset: -3, gender: 1, group: '曾祖辈' },
  { label: '太奶奶', offset: -3, gender: 2, group: '曾祖辈' },
  // 同辈 (0)
  { label: '配偶', offset: 0, gender: 0, group: '同辈' },
  { label: '哥哥', offset: 0, gender: 1, group: '同辈' },
  { label: '嫂子', offset: 0, gender: 2, group: '同辈' },
  { label: '弟弟', offset: 0, gender: 1, group: '同辈' },
  { label: '弟媳', offset: 0, gender: 2, group: '同辈' },
  { label: '姐姐', offset: 0, gender: 2, group: '同辈' },
  { label: '姐夫', offset: 0, gender: 1, group: '同辈' },
  { label: '妹妹', offset: 0, gender: 2, group: '同辈' },
  { label: '妹夫', offset: 0, gender: 1, group: '同辈' },
  { label: '堂哥', offset: 0, gender: 1, group: '同辈' },
  { label: '堂嫂', offset: 0, gender: 2, group: '同辈' },
  { label: '堂弟', offset: 0, gender: 1, group: '同辈' },
  { label: '堂弟媳', offset: 0, gender: 2, group: '同辈' },
  { label: '堂姐', offset: 0, gender: 2, group: '同辈' },
  { label: '堂姐夫', offset: 0, gender: 1, group: '同辈' },
  { label: '堂妹', offset: 0, gender: 2, group: '同辈' },
  { label: '堂妹夫', offset: 0, gender: 1, group: '同辈' },
  { label: '表哥', offset: 0, gender: 1, group: '同辈' },
  { label: '表弟', offset: 0, gender: 1, group: '同辈' },
  { label: '表姐', offset: 0, gender: 2, group: '同辈' },
  { label: '表妹', offset: 0, gender: 2, group: '同辈' },
  // 子辈 (+1)
  { label: '儿子', offset: 1, gender: 1, group: '晚辈' },
  { label: '儿媳', offset: 1, gender: 2, group: '晚辈' },
  { label: '女儿', offset: 1, gender: 2, group: '晚辈' },
  { label: '女婿', offset: 1, gender: 1, group: '晚辈' },
  { label: '侄子', offset: 1, gender: 1, group: '晚辈' },
  { label: '侄女', offset: 1, gender: 2, group: '晚辈' },
  { label: '外甥', offset: 1, gender: 1, group: '晚辈' },
  { label: '外甥女', offset: 1, gender: 2, group: '晚辈' },
  // 孙辈 (+2)
  { label: '孙子', offset: 2, gender: 1, group: '孙辈' },
  { label: '孙女', offset: 2, gender: 2, group: '孙辈' },
  { label: '外孙', offset: 2, gender: 1, group: '孙辈' },
  { label: '外孙女', offset: 2, gender: 2, group: '孙辈' },
  // 曾孙辈 (+3)
  { label: '曾孙', offset: 3, gender: 1, group: '曾孙辈' },
  { label: '曾孙女', offset: 3, gender: 2, group: '曾孙辈' }
]

export function findRelationOption(label: string): RelationOption | undefined {
  return RELATION_OPTIONS.find(r => r.label === label)
}

/**
 * 以「当前登录用户所在辈分」为视角，动态生成每一代的称谓标签
 * 彻底解决“自己刚建家族就被叫成祖辈”的问题，每个亲戚看到的都是自己视角的辈分！
 */
export function getRelativeGenerationLabel(generation: number, myGeneration?: number | null): string {
  const numStr = `第${generation}代`
  if (!myGeneration || myGeneration <= 0) {
    return numStr
  }
  const diff = generation - myGeneration
  if (diff === 0) return `${numStr} · 吾辈（我）`
  if (diff === -1) return `${numStr} · 父辈`
  if (diff === -2) return `${numStr} · 祖辈`
  if (diff === -3) return `${numStr} · 曾祖辈`
  if (diff <= -4) return `${numStr} · 高祖辈`
  if (diff === 1) return `${numStr} · 子辈`
  if (diff === 2) return `${numStr} · 孙辈`
  return `${numStr} · 曾孙辈`
}

/**
 * 生成发给亲友的微信邀请文案（附带 ht-libra.top 一键直达链接 + 6 位邀请码）
 */
export function buildInviteShareText(familyName: string, inviteCode: string): string {
  const link = `https://ht-libra.top/family-tree/h5/#/pages/family-tree/join-family?inviteCode=${inviteCode}`
  return `我邀请你加入「${familyName}」家族树，点下面链接即可认领自己或补充亲友资料，系统会自动按亲属关系排辈分：\n${link}\n家族邀请码：${inviteCode}`
}

export interface KinshipNodeLike {
  _id?: string
  userId?: string
  name: string
  generation?: number
  gender?: number
  parentId?: string
  birthday?: string
  relation?: string
  children?: KinshipNodeLike[]
}

export interface KinshipResult {
  title: string
  chainText: string
  upSteps: number
  downSteps: number
  exact: boolean
}

function compareBirthOrder(selfBirthday?: string, targetBirthday?: string): 'older' | 'younger' | 'unknown' {
  if (!selfBirthday || !targetBirthday) return 'unknown'
  const a = selfBirthday.trim().slice(0, 10)
  const b = targetBirthday.trim().slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(a) || !/^\d{4}-\d{2}-\d{2}$/.test(b)) return 'unknown'
  if (b < a) return 'older'
  if (b > a) return 'younger'
  return 'unknown'
}

/**
 * 基于家族树父子图执行双向 BFS，计算「当前用户 -> 目标成员」的中文精准称谓与血缘路径
 */
export function calculateKinshipBetween(
  tree: KinshipNodeLike[],
  selfMemberId: string,
  targetMemberId: string
): KinshipResult | null {
  if (!tree?.length || !selfMemberId || !targetMemberId) return null

  const map: Record<string, KinshipNodeLike> = {}
  const parentOf: Record<string, string> = {}
  const childrenOf: Record<string, string[]> = {}

  const walk = (nodes: KinshipNodeLike[], pid = '') => {
    for (const n of nodes || []) {
      if (!n?._id) continue
      map[n._id] = n
      const actualPid = pid || n.parentId || ''
      if (actualPid) {
        parentOf[n._id] = actualPid
        if (!childrenOf[actualPid]) childrenOf[actualPid] = []
        if (!childrenOf[actualPid].includes(n._id)) childrenOf[actualPid].push(n._id)
      }
      if (n.children?.length) walk(n.children, n._id)
    }
  }
  walk(tree)

  const selfNode = map[selfMemberId]
  const targetNode = map[targetMemberId]
  if (!selfNode || !targetNode) return null

  if (selfMemberId === targetMemberId) {
    return { title: '本人', chainText: '这就是您自己', upSteps: 0, downSteps: 0, exact: true }
  }

  // BFS 寻找最短血缘路径（只沿父子边走，避免绕远）
  type EdgeStep = { id: string; dir: 'up' | 'down' }
  const visited = new Set<string>([selfMemberId])
  const queue: Array<{ id: string; path: EdgeStep[] }> = [{ id: selfMemberId, path: [] }]
  let foundPath: EdgeStep[] | null = null

  while (queue.length > 0) {
    const cur = queue.shift()!
    if (cur.id === targetMemberId) {
      foundPath = cur.path
      break
    }
    const p = parentOf[cur.id]
    if (p && map[p] && !visited.has(p)) {
      visited.add(p)
      queue.push({ id: p, path: [...cur.path, { id: p, dir: 'up' }] })
    }
    const chList = childrenOf[cur.id] || []
    for (const cid of chList) {
      if (map[cid] && !visited.has(cid)) {
        visited.add(cid)
        queue.push({ id: cid, path: [...cur.path, { id: cid, dir: 'down' }] })
      }
    }
  }

  const g = targetNode.gender || 0 // 1男 2女
  const order = compareBirthOrder(selfNode.birthday, targetNode.birthday)

  if (foundPath && foundPath.length > 0) {
    // 统计先上后下的步数
    let up = 0
    let down = 0
    let switched = false
    let validTreePath = true
    for (const step of foundPath) {
      if (step.dir === 'up') {
        if (switched) validTreePath = false
        up += 1
      } else {
        switched = true
        down += 1
      }
    }

    const firstUpNode = up >= 1 ? map[foundPath[0].id] : null
    const isMaternal = firstUpNode?.gender === 2
    const firstDownNode = down >= 1 && up === 0 ? map[foundPath[0].id] : null
    const viaDaughter = firstDownNode?.gender === 2

    let title = ''
    if (validTreePath) {
      if (up === 1 && down === 0) {
        title = g === 1 ? '父亲' : g === 2 ? '母亲' : '父母'
      } else if (up === 2 && down === 0) {
        if (isMaternal) title = g === 1 ? '外公' : g === 2 ? '外婆' : '外祖父母'
        else title = g === 1 ? '爷爷' : g === 2 ? '奶奶' : '祖父母'
      } else if (up === 3 && down === 0) {
        title = g === 1 ? '太爷爷' : g === 2 ? '太奶奶' : '曾祖父母'
      } else if (up === 0 && down === 1) {
        title = g === 1 ? '儿子' : g === 2 ? '女儿' : '子女'
      } else if (up === 0 && down === 2) {
        if (viaDaughter) title = g === 1 ? '外孙' : g === 2 ? '外孙女' : '外孙辈'
        else title = g === 1 ? '孙子' : g === 2 ? '孙女' : '孙辈'
      } else if (up === 0 && down === 3) {
        title = g === 1 ? '曾孙' : g === 2 ? '曾孙女' : '曾孙辈'
      } else if (up === 1 && down === 1) {
        if (g === 1) title = order === 'older' ? '哥哥' : order === 'younger' ? '弟弟' : '兄弟'
        else if (g === 2) title = order === 'older' ? '姐姐' : order === 'younger' ? '妹妹' : '姐妹'
        else title = '兄弟姐妹'
      } else if (up === 2 && down === 1) {
        if (isMaternal) title = g === 1 ? '舅舅' : g === 2 ? '姨妈' : '舅姨'
        else title = g === 1 ? '伯父/叔叔' : g === 2 ? '姑姑' : '叔伯姑'
      } else if (up === 1 && down === 2) {
        const siblingNode = map[foundPath[1].id]
        const viaSister = siblingNode?.gender === 2
        if (viaSister) title = g === 1 ? '外甥' : g === 2 ? '外甥女' : '外甥辈'
        else title = g === 1 ? '侄子' : g === 2 ? '侄女' : '侄辈'
      } else if (up === 2 && down === 2) {
        const cousinPrefix = isMaternal ? '表' : '堂'
        if (g === 1) title = order === 'older' ? `${cousinPrefix}哥` : order === 'younger' ? `${cousinPrefix}弟` : `${cousinPrefix}兄弟`
        else if (g === 2) title = order === 'older' ? `${cousinPrefix}姐` : order === 'younger' ? `${cousinPrefix}妹` : `${cousinPrefix}姐妹`
        else title = `${cousinPrefix}亲`
      } else if (up > down) {
        title = `长 ${up - down} 辈亲属`
      } else if (down > up) {
        title = `晚 ${down - up} 辈亲属`
      } else {
        title = '同辈远亲'
      }
    }

    const chainNames = ['我', ...foundPath.map((s) => map[s.id]?.name || '')].filter(Boolean)
    return {
      title: title || '家族亲属',
      chainText: chainNames.join(' → '),
      upSteps: up,
      downSteps: down,
      exact: !!title
    }
  }

  // 未建立直接父子连线时，按辈分差降级推算
  const diff = (targetNode.generation || 1) - (selfNode.generation || 1)
  let fallbackTitle = '同辈亲属'
  if (diff < 0) fallbackTitle = `长 ${Math.abs(diff)} 辈亲属`
  else if (diff > 0) fallbackTitle = `晚 ${diff} 辈亲属`

  return {
    title: fallbackTitle,
    chainText: '尚未建立直接血缘连线（可点击右上角编辑补充参照亲属）',
    upSteps: Math.max(0, -diff),
    downSteps: Math.max(0, diff),
    exact: false
  }
}
