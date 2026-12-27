import { mockCurrentUser } from './data'
import { mockDelay } from '@/utils/mock-config'

let currentUser = { ...mockCurrentUser }

function mockTokenResponse() {
  return {
    token: 'mock_token_' + Date.now(),
    tokenExpired: Date.now() + 7 * 86400000,
    userInfo: { ...currentUser }
  }
}

export default {
  async sendSmsCode(data: any) {
    await mockDelay()
    return { code: 0, msg: '验证码已发送（Mock 模式任意 6 位数字可登录）' }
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

  async appWechatLogin(authData: any) {
    await mockDelay(300)
    const res = mockTokenResponse()
    return {
      token: res.token,
      tokenExpired: res.tokenExpired,
      userInfo: res.userInfo,
      message: 'success'
    }
  },

  async appleLogin(authData: any) {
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

  async passwordRegister(data: any) {
    await mockDelay(300)
    currentUser = {
      ...currentUser,
      phone: data?.phone || currentUser.phone,
      nickname: data?.nickname || currentUser.nickname
    }
    const res = mockTokenResponse()
    return {
      token: res.token,
      tokenExpired: res.tokenExpired,
      userInfo: res.userInfo,
      message: 'success'
    }
  },

  async passwordLogin(data: any) {
    await mockDelay(300)
    const res = mockTokenResponse()
    return {
      token: res.token,
      tokenExpired: res.tokenExpired,
      userInfo: res.userInfo,
      message: 'success'
    }
  },

  async setPhonePassword(data: any) {
    await mockDelay(250)
    const phone = String(data?.phone || '')
    const masked = phone.replace(/(\d{3})\d{4}(\d{4})/, '$1****$2')
    currentUser = { ...currentUser, phone: masked }
    return {
      code: 0,
      msg: '绑定成功，现在可用此手机号和密码在安卓 App 登录',
      data: { phone: masked }
    }
  },

  async login(data: any) {
    await mockDelay()
    return { code: 0, msg: 'success', data: mockTokenResponse() }
  },

  async getProfile() {
    await mockDelay()
    return { code: 0, msg: 'success', data: { ...currentUser } }
  },

  async updateProfile(data: any) {
    await mockDelay()
    currentUser = { ...currentUser, ...data }
    return { code: 0, msg: 'success', data: { ...currentUser } }
  },

  async logout() {
    await mockDelay()
    return { code: 0, msg: 'success' }
  },

  async deleteAccount() {
    await mockDelay(300)
    return { code: 0, msg: '账号已注销' }
  }
}
