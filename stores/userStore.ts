import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import {
  login as loginApi,
  passwordLogin as passwordLoginApi,
  passwordRegister as passwordRegisterApi,
  getProfile,
  updateProfile as updateProfileApi,
  logout as logoutApi,
  deleteAccount as deleteAccountApi
} from '@/api/user'
import type { UserInfo } from '@/api/user'

export const useUserStore = defineStore('user', () => {
  const token = ref<string>('')
  const userInfo = ref<UserInfo | null>(null)

  const isLoggedIn = computed(() => !!token.value)

  const setLoginData = (tokenValue: string, info: UserInfo, tokenExpired?: number) => {
    token.value = tokenValue
    userInfo.value = info
    uni.setStorageSync('uni_id_token', tokenValue)
    if (tokenExpired) {
      uni.setStorageSync('uni_id_token_expired', tokenExpired)
    }
    uni.setStorageSync('userInfo', info)
    const primaryFamilyId = info.familyId || (info.familyIds && info.familyIds[0]) || ''
    if (primaryFamilyId) {
      uni.setStorageSync('currentFamilyId', primaryFamilyId)
    }
  }

  const login = async (params: { phone: string; code: string }) => {
    const res = await loginApi(params)
    if (res.code === 0 && res.data) {
      setLoginData(res.data.token, res.data.userInfo, res.data.tokenExpired)
    }
    return res
  }

  const loginWithPassword = async (params: { phone: string; password: string }) => {
    const res = await passwordLoginApi(params)
    if (res.code === 0 && res.data) {
      setLoginData(res.data.token, res.data.userInfo, res.data.tokenExpired)
    }
    return res
  }

  const registerWithPassword = async (params: { phone: string; password: string; nickname?: string }) => {
    const res = await passwordRegisterApi(params)
    if (res.code === 0 && res.data) {
      setLoginData(res.data.token, res.data.userInfo, res.data.tokenExpired)
    }
    return res
  }

  const clearLocalSession = () => {
    token.value = ''
    userInfo.value = null
    uni.removeStorageSync('uni_id_token')
    uni.removeStorageSync('uni_id_token_expired')
    uni.removeStorageSync('token')
    uni.removeStorageSync('tokenExpired')
    uni.removeStorageSync('userInfo')
    uni.removeStorageSync('currentFamilyId')
  }

  const logout = async () => {
    try {
      await logoutApi()
    } catch (error) {
      console.error('退出登录失败:', error)
    } finally {
      clearLocalSession()
    }
  }

  const deleteAccount = async () => {
    const res = await deleteAccountApi()
    if (res.code === 0) {
      clearLocalSession()
    }
    return res
  }

  const fetchProfile = async () => {
    initFromStorage()
    try {
      const res = await getProfile()
      if (res.code === 0 && res.data) {
        const currentFamilyName = userInfo.value?.familyName
        userInfo.value = {
          ...res.data,
          familyName: res.data.familyName || currentFamilyName || ''
        }
        uni.setStorageSync('userInfo', userInfo.value)
        if (!uni.getStorageSync('currentFamilyId') && res.data.familyId) {
          uni.setStorageSync('currentFamilyId', res.data.familyId)
        }
      }
    } catch (error) {
      console.error('获取用户信息失败:', error)
    }
  }

  const updateProfile = async (data: { nickname?: string; avatar?: string; gender?: number }) => {
    const res = await updateProfileApi(data)
    if (res.code === 0 && userInfo.value) {
      userInfo.value = { ...userInfo.value, ...data }
      uni.setStorageSync('userInfo', userInfo.value)
    }
    return res
  }

  const initFromStorage = () => {
    const storedToken = uni.getStorageSync('uni_id_token')
    const storedUserInfo = uni.getStorageSync('userInfo')
    if (storedToken) token.value = storedToken
    if (storedUserInfo) userInfo.value = storedUserInfo
  }

  return {
    token,
    userInfo,
    isLoggedIn,
    login,
    loginWithPassword,
    registerWithPassword,
    setLoginData,
    logout,
    deleteAccount,
    fetchProfile,
    updateProfile,
    initFromStorage
  }
})
