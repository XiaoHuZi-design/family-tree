import { mockCurrentUser } from './data'
import { mockDelay } from '@/utils/mock-config'

function mockTokenResponse() {
  return {
    token: 'mock_token_' + Date.now(),
    tokenExpired: Date.now() + 7 * 86400000,
    userInfo: mockCurrentUser
  }
}

export default {
  async sendSmsCode(data: any) {
    await mockDelay()
    return { code: 0, msg: 'success' }
  },

  async wxLogin(code: string) {
    await mockDelay(300)
    const res = mockTokenResponse()
    return {
      token: res.token,
      tokenExpired: res.tokenExpired,
      userInfo: res.userInfo,
      message: 'success'
    }
  },

  async phoneLogin(data: any) {
    await mockDelay(300)
    const res = mockTokenResponse()
    return {
      token: res.token,
      tokenExpired: res.tokenExpired,
      userInfo: res.userInfo,
      message: 'success'
    }
  },

  async login(data: any) {
    await mockDelay()
    return { code: 0, msg: 'success', data: mockTokenResponse() }
  },

  async getProfile() {
    await mockDelay()
    return { code: 0, msg: 'success', data: mockCurrentUser }
  },

  async updateProfile(data: any) {
    await mockDelay()
    return { code: 0, msg: 'success', data: { ...mockCurrentUser, ...data } }
  },

  async logout() {
    await mockDelay()
    return { code: 0, msg: 'success' }
  }
}
