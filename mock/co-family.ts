import { mockMembers, MockMember } from './data'
import { mockDelay } from '@/utils/mock-config'

let members: MockMember[] = [...mockMembers]
let families = [
  {
    _id: 'f1',
    id: 'f1',
    familyName: '张氏家族',
    description: '世代相传，家风永续',
    coverImage: '',
    inviteCode: 'ZHANG8',
    ownerId: 'm1',
    memberCount: mockMembers.length,
    role: 'admin',
    isOwner: false
  }
]

function buildTree(): any[] {
  const map: Record<string, any> = {}
  const roots: any[] = []

  for (const m of members) {
    map[m._id] = { ...m, children: [] }
  }
  for (const m of members) {
    if (m.parentId && map[m.parentId]) {
      map[m.parentId].children.push(map[m._id])
    } else {
      roots.push(map[m._id])
    }
  }
  return roots
}

export default {
  async createFamily(data: any) {
    await mockDelay()
    const id = 'f_' + Date.now()
    const inviteCode = Math.random().toString(36).substring(2, 8).toUpperCase()
    const newFamily = {
      _id: id,
      id,
      familyName: data.familyName || '我的家族',
      description: data.description || '',
      coverImage: '',
      inviteCode,
      ownerId: 'm6',
      memberCount: 1,
      role: 'owner',
      isOwner: true
    }
    families.unshift(newFamily)
    return { code: 0, msg: 'success', data: { familyId: id, familyName: newFamily.familyName, inviteCode } }
  },

  async getFamilyDetail(familyId: string) {
    await mockDelay()
    const f = families.find(x => x._id === familyId) || families[0]
    return {
      code: 0,
      msg: 'success',
      data: {
        ...f,
        memberCount: members.length,
        myRole: f.role
      }
    }
  },

  async updateFamily(familyId: string, data: any) {
    await mockDelay()
    const f = families.find(x => x._id === familyId)
    if (!f) return { code: 404, msg: '家族不存在' }
    if (data.familyName) f.familyName = data.familyName
    if (data.description !== undefined) f.description = data.description
    return { code: 0, msg: 'success', data }
  },

  async regenerateInviteCode(familyId: string) {
    await mockDelay()
    const f = families.find(x => x._id === familyId)
    if (!f) return { code: 404, msg: '家族不存在' }
    f.inviteCode = Math.random().toString(36).substring(2, 8).toUpperCase()
    return { code: 0, msg: 'success', data: { inviteCode: f.inviteCode } }
  },

  async joinFamilyByCode(inviteCode: string) {
    await mockDelay()
    const clean = (inviteCode || '').trim().toUpperCase()
    const f = families.find(x => x.inviteCode === clean)
    if (!f) return { code: 404, msg: '邀请码无效（Mock 测试码：ZHANG8）' }
    return { code: 0, msg: '加入家族成功', data: { familyId: f._id, familyName: f.familyName, alreadyJoined: true } }
  },

  async getMyFamilies() {
    await mockDelay()
    return { code: 0, msg: 'success', data: families.map(f => ({ ...f, memberCount: members.length })) }
  },

  async getFamilyTree(familyId: string) {
    await mockDelay()
    const f = families.find(x => x._id === familyId) || families[0]
    return {
      code: 0,
      msg: 'success',
      data: {
        tree: buildTree(),
        total: members.length,
        familyName: f?.familyName || '张氏家族',
        inviteCode: f?.inviteCode || 'ZHANG8'
      }
    }
  },

  async getMemberDetail(memberId: string) {
    await mockDelay()
    const m = members.find(x => x._id === memberId)
    if (!m) return { code: 404, msg: '成员不存在' }
    return { code: 0, msg: 'success', data: { id: m._id, ...m } }
  },

  async addMember(data: any) {
    await mockDelay()
    const cleanName = (data.name || '').trim()
    if (!data.allowDuplicate) {
      const dups = members.filter(m => m.name === cleanName)
      if (dups.length > 0) {
        return { code: 409, msg: `家族中已存在名为「${cleanName}」的成员`, data: { duplicates: dups } }
      }
    }
    const id = 'm' + (members.length + 1) + '_' + Date.now()
    const newMember: MockMember = {
      _id: id,
      name: data.name || '',
      generation: data.generation || 1,
      relation: data.relation || '',
      gender: data.gender || 0,
      parentId: data.parentId || '',
      phone: data.contact?.phone || '',
      wechat: data.contact?.wechat || '',
      homeAddress: data.contact?.homeAddress || '',
      graveAddress: data.contact?.graveAddress || '',
      graveLocation: data.contact?.graveLocation || null,
      avatar: '',
      role: 'member',
      birthday: data.birthday || null,
      remark: data.remark || ''
    }
    members.push(newMember)
    return { code: 0, msg: 'success', data: { memberId: id } }
  },

  async updateMember(memberId: string, data: any) {
    await mockDelay()
    const idx = members.findIndex(x => x._id === memberId)
    if (idx === -1) return { code: 404, msg: '成员不存在' }
    members[idx] = { ...members[idx], ...data }
    return { code: 0, msg: 'success' }
  },

  async searchMembers(familyId: string, keyword: string) {
    await mockDelay()
    const list = members.filter(m => m.name.includes(keyword))
    return { code: 0, msg: 'success', data: { list, total: list.length } }
  },

  async getContactsByGeneration(familyId: string) {
    await mockDelay()
    const grouped: Record<number, any[]> = {}
    for (const m of members) {
      if (!grouped[m.generation]) grouped[m.generation] = []
      grouped[m.generation].push(m)
    }
    return { code: 0, msg: 'success', data: grouped }
  },

  async getContactList(familyId: string) {
    await mockDelay()
    return { code: 0, msg: 'success', data: { list: members.map(m => ({ id: m._id, userId: m._id, ...m })) } }
  },

  async deleteMember(memberId: string) {
    await mockDelay()
    members = members.filter(x => x._id !== memberId)
    return { code: 0, msg: 'success', data: { memberId } }
  },

  async transferOwnership(familyId: string, targetMemberId: string) {
    await mockDelay()
    const target = members.find(x => x._id === targetMemberId)
    if (!target) return { code: 404, msg: '成员不存在' }
    members.forEach(m => {
      if (m.role === 'owner') m.role = 'admin'
    })
    target.role = 'owner'
    const f = families.find(x => x._id === familyId)
    if (f) f.ownerId = target._id
    return { code: 0, msg: '族主移交成功', data: { newOwnerMemberId: target._id } }
  },

  async linkExistingMember(data: any) {
    await mockDelay()
    const existing = members.find(x => x._id === data.existingMemberId)
    const refM = members.find(x => x._id === data.relativeToMemberId)
    if (!existing || !refM) return { code: 404, msg: '成员不存在' }
    if (['父亲', '母亲', '爸爸', '妈妈'].includes(data.relation) && !refM.parentId) {
      refM.parentId = existing._id
    } else if (['儿子', '女儿'].includes(data.relation) && !existing.parentId) {
      existing.parentId = refM._id
    }
    return { code: 0, msg: '已关联为同一人', data: { memberId: existing._id } }
  },

  async mergeDuplicateMembers(data: any) {
    await mockDelay()
    const keep = members.find(x => x._id === data.keepMemberId)
    const rem = members.find(x => x._id === data.removeMemberId)
    if (!keep || !rem) return { code: 404, msg: '成员不存在' }
    members.forEach(m => {
      if (m.parentId === rem._id && m._id !== keep._id) m.parentId = keep._id
    })
    members = members.filter(x => x._id !== rem._id)
    return { code: 0, msg: '合并成功', data: { keepMemberId: keep._id, removedMemberId: rem._id } }
  }
}
