/**
 * 家族状态管理 Store
 */

import { defineStore } from 'pinia'
import { ref } from 'vue'
import familyApi, { type FamilyMember } from '@/api/family'

export const useFamilyStore = defineStore('family', () => {
  const familyTree = ref<FamilyMember[]>([])
  const familyName = ref<string>('我的家族')
  const inviteCode = ref<string>('')
  const currentMember = ref<FamilyMember | null>(null)
  const memberList = ref<FamilyMember[]>([])
  const searchQuery = ref<string>('')
  const loading = ref<boolean>(false)

  const fetchFamilyTree = async (): Promise<void> => {
    loading.value = true
    try {
      const meta = await familyApi.getFamilyTreeWithMeta()
      familyTree.value = meta.tree || []
      if (meta.familyName) {
        familyName.value = meta.familyName
        const userInfo = uni.getStorageSync('userInfo') || {}
        userInfo.familyName = meta.familyName
        uni.setStorageSync('userInfo', userInfo)
      }
      inviteCode.value = meta.inviteCode || ''
    } catch (error) {
      console.error('Store: 获取家族树失败', error)
      familyTree.value = []
    } finally {
      loading.value = false
    }
  }

  const fetchMemberDetail = async (memberId: string): Promise<void> => {
    loading.value = true
    try {
      const data = await familyApi.getMemberDetail(memberId)
      currentMember.value = data
    } catch (error) {
      console.error('Store: 获取成员详情失败', error)
      currentMember.value = null
    } finally {
      loading.value = false
    }
  }

  const addMember = async (memberData: Partial<FamilyMember>): Promise<FamilyMember> => {
    loading.value = true
    try {
      const data = await familyApi.addMember(memberData)
      await fetchFamilyTree()
      return data
    } finally {
      loading.value = false
    }
  }

  const updateMember = async (
    memberId: string,
    memberData: Partial<FamilyMember>
  ): Promise<FamilyMember> => {
    loading.value = true
    try {
      const data = await familyApi.updateMember(memberId, memberData)
      if (currentMember.value?._id === memberId) {
        await fetchMemberDetail(memberId)
      }
      await fetchFamilyTree()
      return data
    } finally {
      loading.value = false
    }
  }

  const searchMembers = async (keyword: string): Promise<FamilyMember[]> => {
    loading.value = true
    searchQuery.value = keyword
    try {
      const data = await familyApi.searchMembers(keyword)
      memberList.value = data
      return data
    } finally {
      loading.value = false
    }
  }

  const fetchContactsByGeneration = async (generation?: number): Promise<void> => {
    loading.value = true
    try {
      const data = await familyApi.getContactsByGeneration(generation)
      memberList.value = data || []
    } catch (error) {
      console.error('Store: 获取通讯录失败', error)
      memberList.value = []
    } finally {
      loading.value = false
    }
  }

  const deleteMember = async (memberId: string): Promise<boolean> => {
    loading.value = true
    try {
      const result = await familyApi.deleteMember(memberId)
      if (result) {
        await fetchFamilyTree()
        if (currentMember.value?._id === memberId) {
          currentMember.value = null
        }
      }
      return result
    } finally {
      loading.value = false
    }
  }

  const switchFamily = async (familyId: string, name?: string): Promise<void> => {
    uni.setStorageSync('currentFamilyId', familyId)
    const userInfo = uni.getStorageSync('userInfo') || {}
    userInfo.familyId = familyId
    if (!Array.isArray(userInfo.familyIds)) userInfo.familyIds = []
    if (!userInfo.familyIds.includes(familyId)) {
      userInfo.familyIds.push(familyId)
    }
    if (name) {
      userInfo.familyName = name
      familyName.value = name
    }
    uni.setStorageSync('userInfo', userInfo)
    await fetchFamilyTree()
  }

  const clearCurrentMember = (): void => {
    currentMember.value = null
  }

  const clearSearch = (): void => {
    searchQuery.value = ''
    memberList.value = []
  }

  const resetState = (): void => {
    familyTree.value = []
    familyName.value = '我的家族'
    inviteCode.value = ''
    currentMember.value = null
    memberList.value = []
    searchQuery.value = ''
    loading.value = false
  }

  return {
    familyTree,
    familyName,
    inviteCode,
    currentMember,
    memberList,
    searchQuery,
    loading,
    fetchFamilyTree,
    fetchMemberDetail,
    addMember,
    updateMember,
    searchMembers,
    fetchContactsByGeneration,
    deleteMember,
    switchFamily,
    clearCurrentMember,
    clearSearch,
    resetState
  }
})

export default useFamilyStore
