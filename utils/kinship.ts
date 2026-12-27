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
