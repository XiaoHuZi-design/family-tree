/**
 * 家族相关 API
 * 统一调用 uniCloud 云对象 co-family
 */

export interface FamilyMember {
  _id?: string
  userId?: string
  familyId?: string
  name: string
  avatar?: string
  generation: number
  relation?: string
  role?: 'owner' | 'admin' | 'member'
  phone?: string
  wechat?: string
  homeAddress?: string
  graveAddress?: string
  graveLocation?: { latitude: number; longitude: number } | null
  remark?: string
  birthday?: string
  deathDate?: string
  parentId?: string
  relativeToMemberId?: string
  children?: FamilyMember[]
  gender?: number
}

export interface FamilyPreview {
  familyId: string
  familyName: string
  description: string
  memberCount: number
  alreadyJoined: boolean
  members: Array<{
    _id: string
    name: string
    generation: number
    relation: string
    gender: number
    claimed: boolean
  }>
}

export interface JoinFamilyPayload {
  inviteCode: string
  claimMemberId?: string
  relativeToMemberId?: string
  relation?: string
  name?: string
  gender?: number
  phone?: string
}

export interface FamilyInfo {
  _id: string
  id: string
  familyName: string
  description?: string
  coverImage?: string
  inviteCode?: string
  memberCount: number
  role?: 'owner' | 'admin' | 'member'
  myRole?: 'owner' | 'admin' | 'member'
  isOwner?: boolean
}

interface ApiResponse<T = any> {
  code: number
  msg: string
  data?: T
}

function getCloudObject() {
  return uniCloud.importObject('co-family')
}

export function getCurrentFamilyId(): string {
  const current = uni.getStorageSync('currentFamilyId')
  if (current) return current
  const userInfo = uni.getStorageSync('userInfo')
  if (userInfo?.familyId) return userInfo.familyId
  const familyIds = userInfo?.familyIds
  if (Array.isArray(familyIds) && familyIds.length > 0) return familyIds[0]
  return ''
}

function handleResult(result: ApiResponse<any>) {
  if (result && result.code === 0) return result.data
  throw new Error(result?.msg || '请求失败')
}

function normalizeMember(m: any): FamilyMember {
  return {
    _id: m._id || m.id || '',
    userId: m.userId || '',
    familyId: m.familyId || '',
    name: m.name || '',
    avatar: m.avatar || '',
    generation: m.generation || 1,
    relation: m.relation || '',
    role: m.role || 'member',
    phone: m.phone || '',
    wechat: m.wechat || '',
    homeAddress: m.homeAddress || '',
    graveAddress: m.graveAddress || '',
    graveLocation: m.graveLocation || null,
    remark: m.remark || '',
    birthday: m.birthday || '',
    deathDate: m.deathDate || '',
    gender: m.gender || 0,
    parentId: m.parentId || ''
  }
}

function normalizeTree(nodes: any[]): FamilyMember[] {
  return (nodes || []).map(node => ({
    ...normalizeMember(node),
    children: node.children?.length ? normalizeTree(node.children) : undefined
  }))
}

async function createFamily(data: { familyName: string; description?: string }): Promise<{ familyId: string; familyName: string; inviteCode: string }> {
  const result = await getCloudObject().createFamily(data)
  return handleResult(result)
}

async function getFamilyDetail(familyId?: string): Promise<FamilyInfo | null> {
  try {
    const id = familyId || getCurrentFamilyId()
    if (!id) return null
    const result = await getCloudObject().getFamilyDetail(id)
    return handleResult(result)
  } catch (error) {
    console.error('getFamilyDetail error:', error)
    return null
  }
}

async function updateFamily(familyId: string, data: { familyName?: string; description?: string }): Promise<any> {
  const result = await getCloudObject().updateFamily(familyId, data)
  return handleResult(result)
}

async function regenerateInviteCode(familyId?: string): Promise<{ inviteCode: string }> {
  const id = familyId || getCurrentFamilyId()
  const result = await getCloudObject().regenerateInviteCode(id)
  return handleResult(result)
}

async function previewFamilyByCode(inviteCode: string): Promise<FamilyPreview> {
  const result = await getCloudObject().previewFamilyByCode(inviteCode)
  return handleResult(result)
}

async function joinFamilyByCode(payload: string | JoinFamilyPayload): Promise<{ familyId: string; familyName: string; memberId?: string; alreadyJoined?: boolean }> {
  const result = await getCloudObject().joinFamilyByCode(payload)
  return handleResult(result)
}

async function getMyFamilies(): Promise<FamilyInfo[]> {
  try {
    const result = await getCloudObject().getMyFamilies()
    return handleResult(result) || []
  } catch (error) {
    console.error('getMyFamilies error:', error)
    return []
  }
}

async function getFamilyTreeWithMeta(): Promise<{ tree: FamilyMember[]; total: number; familyName: string; inviteCode: string }> {
  try {
    const familyId = getCurrentFamilyId()
    if (!familyId) return { tree: [], total: 0, familyName: '我的家族', inviteCode: '' }
    const result = await getCloudObject().getFamilyTree(familyId)
    const data = handleResult(result)
    return {
      tree: normalizeTree(data?.tree || []),
      total: data?.total || 0,
      familyName: data?.familyName || '我的家族',
      inviteCode: data?.inviteCode || ''
    }
  } catch (error: any) {
    console.error('getFamilyTree error:', error)
    return { tree: [], total: 0, familyName: '我的家族', inviteCode: '' }
  }
}

async function getFamilyTree(): Promise<FamilyMember[]> {
  const res = await getFamilyTreeWithMeta()
  return res.tree
}

async function getMemberDetail(memberId: string): Promise<FamilyMember | null> {
  try {
    const result = await getCloudObject().getMemberDetail(memberId)
    const data = handleResult(result)
    return data ? normalizeMember(data) : null
  } catch (error: any) {
    console.error('getMemberDetail error:', error)
    return null
  }
}

async function addMember(memberData: Partial<FamilyMember> & { allowDuplicate?: boolean }): Promise<any> {
  const familyId = memberData.familyId || getCurrentFamilyId()
  const result = await getCloudObject().addMember({
    familyId,
    name: memberData.name,
    generation: memberData.generation,
    relation: memberData.relation || '',
    gender: memberData.gender || 0,
    avatar: memberData.avatar || '',
    parentId: memberData.parentId || '',
    relativeToMemberId: memberData.relativeToMemberId || '',
    birthday: memberData.birthday || '',
    deathDate: memberData.deathDate || '',
    remark: memberData.remark || '',
    allowDuplicate: !!memberData.allowDuplicate,
    contact: {
      phone: memberData.phone || '',
      wechat: memberData.wechat || '',
      homeAddress: memberData.homeAddress || '',
      graveAddress: memberData.graveAddress || '',
      graveLocation: memberData.graveLocation || null
    }
  })
  return handleResult(result)
}

async function linkExistingMember(payload: {
  familyId?: string
  existingMemberId: string
  relativeToMemberId: string
  relation: string
}): Promise<any> {
  const familyId = payload.familyId || getCurrentFamilyId()
  const result = await getCloudObject().linkExistingMember({
    ...payload,
    familyId
  })
  return handleResult(result)
}

async function mergeDuplicateMembers(payload: {
  familyId?: string
  keepMemberId: string
  removeMemberId: string
}): Promise<any> {
  const familyId = payload.familyId || getCurrentFamilyId()
  const result = await getCloudObject().mergeDuplicateMembers({
    ...payload,
    familyId
  })
  return handleResult(result)
}

async function updateMember(memberId: string, memberData: Partial<FamilyMember>): Promise<any> {
  const result = await getCloudObject().updateMember(memberId, memberData)
  return handleResult(result)
}

async function searchMembers(keyword: string): Promise<FamilyMember[]> {
  try {
    const familyId = getCurrentFamilyId()
    if (!familyId || !keyword) return []
    const result = await getCloudObject().searchMembers(familyId, keyword)
    const data = handleResult(result)
    return (data?.list || []).map(normalizeMember)
  } catch (error: any) {
    console.error('searchMembers error:', error)
    return []
  }
}

async function getContactsByGeneration(generation?: number): Promise<FamilyMember[]> {
  try {
    const familyId = getCurrentFamilyId()
    if (!familyId) return []
    const result = await getCloudObject().getContactList(familyId)
    const data = handleResult(result)
    const list = (data?.list || []).map(normalizeMember)
    return generation ? list.filter((m: FamilyMember) => m.generation === generation) : list
  } catch (error: any) {
    console.error('getContactsByGeneration error:', error)
    return []
  }
}

async function deleteMember(memberId: string): Promise<boolean> {
  const result = await getCloudObject().deleteMember(memberId)
  handleResult(result)
  return true
}

async function transferOwnership(familyId: string, targetMemberId: string): Promise<any> {
  const result = await getCloudObject().transferOwnership(familyId, targetMemberId)
  return handleResult(result)
}

async function getFamilyStats(): Promise<{
  totalMembers: number
  generationCounts: Record<number, number>
  familyName: string
}> {
  try {
    const meta = await getFamilyTreeWithMeta()
    const generationCounts: Record<number, number> = {}
    let total = 0

    const countMembers = (nodes: FamilyMember[]) => {
      for (const node of nodes) {
        const gen = node.generation || 1
        generationCounts[gen] = (generationCounts[gen] || 0) + 1
        total++
        if (node.children?.length) countMembers(node.children)
      }
    }
    countMembers(meta.tree)

    return { totalMembers: total, generationCounts, familyName: meta.familyName }
  } catch (error: any) {
    console.error('getFamilyStats error:', error)
    return { totalMembers: 0, generationCounts: {}, familyName: '' }
  }
}

export const familyApi = {
  createFamily,
  previewFamilyByCode,
  getFamilyDetail,
  updateFamily,
  regenerateInviteCode,
  joinFamilyByCode,
  getMyFamilies,
  getFamilyTreeWithMeta,
  getFamilyTree,
  getMemberDetail,
  addMember,
  linkExistingMember,
  mergeDuplicateMembers,
  updateMember,
  searchMembers,
  getContactsByGeneration,
  deleteMember,
  transferOwnership,
  getFamilyStats
}

export default familyApi
