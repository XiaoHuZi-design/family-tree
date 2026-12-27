export interface UserInfo {
  _id: string
  nickname: string
  avatar: string
  phone: string
  role: 'owner' | 'admin' | 'member'
  familyId?: string
  familyIds?: string[]
  familyName?: string
}

interface ApiResponse<T = any> {
  code: number
  msg: string
  data: T
}

interface LoginParams {
  phone: string
  code: string
}

interface LoginResponse {
  token: string
  tokenExpired?: number
  userInfo: UserInfo
}

interface UpdateProfileParams {
  nickname?: string
  avatar?: string
  gender?: number
}

function getCloudObject() {
  return uniCloud.importObject('co-user')
}

function normalizeUserInfo(raw: any, fallbackPhone = ''): UserInfo {
  const familyIds = Array.isArray(raw?.familyIds) ? raw.familyIds : []
  return {
    _id: raw?._id || raw?.uid || '',
    nickname: raw?.nickname || '家族成员',
    avatar: raw?.avatar || '',
    phone: raw?.phone || fallbackPhone,
    role: raw?.role || 'member',
    familyId: raw?.familyId || familyIds[0] || '',
    familyIds,
    familyName: raw?.familyName || ''
  }
}

export async function sendSmsCode(phone: string): Promise<ApiResponse<null>> {
  try {
    const result = await getCloudObject().sendSmsCode({ phone })
    return { code: result?.code ?? 0, msg: result?.msg || '验证码已发送', data: null }
  } catch (error: any) {
    return { code: error.code || -1, msg: error.message || '发送验证码失败', data: null }
  }
}

export async function login(params: LoginParams): Promise<ApiResponse<LoginResponse>> {
  try {
    const result = await getCloudObject().phoneLogin(params)
    if (result && result.token) {
      return {
        code: 0,
        msg: 'success',
        data: {
          token: result.token,
          tokenExpired: result.tokenExpired,
          userInfo: normalizeUserInfo(result.userInfo, params.phone)
        }
      }
    }
    return { code: -1, msg: result?.message || result?.msg || '登录失败', data: null as any }
  } catch (error: any) {
    return { code: error.code || -1, msg: error.message || '登录失败', data: null as any }
  }
}

export async function passwordRegister(params: {
  phone: string
  password: string
  nickname?: string
}): Promise<ApiResponse<LoginResponse>> {
  try {
    const result = await getCloudObject().passwordRegister(params)
    if (result && result.token) {
      return {
        code: 0,
        msg: 'success',
        data: {
          token: result.token,
          tokenExpired: result.tokenExpired,
          userInfo: normalizeUserInfo(result.userInfo, params.phone)
        }
      }
    }
    return { code: -1, msg: result?.message || result?.msg || '注册失败', data: null as any }
  } catch (error: any) {
    return { code: error.code || -1, msg: error.message || '注册失败', data: null as any }
  }
}

export async function passwordLogin(params: {
  phone: string
  password: string
}): Promise<ApiResponse<LoginResponse>> {
  try {
    const result = await getCloudObject().passwordLogin(params)
    if (result && result.token) {
      return {
        code: 0,
        msg: 'success',
        data: {
          token: result.token,
          tokenExpired: result.tokenExpired,
          userInfo: normalizeUserInfo(result.userInfo, params.phone)
        }
      }
    }
    return { code: -1, msg: result?.message || result?.msg || '登录失败', data: null as any }
  } catch (error: any) {
    return { code: error.code || -1, msg: error.message || '登录失败', data: null as any }
  }
}

export async function setPhonePassword(params: {
  phone: string
  password: string
}): Promise<ApiResponse<{ phone: string }>> {
  try {
    const result = await getCloudObject().setPhonePassword(params)
    if (result && result.code === 0) {
      return { code: 0, msg: result.msg || '设置成功', data: result.data }
    }
    return { code: result?.code || -1, msg: result?.msg || '设置失败', data: null as any }
  } catch (error: any) {
    return { code: error.code || -1, msg: error.message || '设置失败', data: null as any }
  }
}

export async function wxLogin(code: string): Promise<ApiResponse<LoginResponse>> {
  try {
    const result = await getCloudObject().wxLogin(code)
    if (result && result.token) {
      return {
        code: 0,
        msg: 'success',
        data: {
          token: result.token,
          tokenExpired: result.tokenExpired,
          userInfo: normalizeUserInfo(result.userInfo)
        }
      }
    }
    return { code: -1, msg: result?.message || result?.msg || '微信登录失败', data: null as any }
  } catch (error: any) {
    return { code: error.code || -1, msg: error.message || '微信登录失败', data: null as any }
  }
}

export async function appWechatLogin(authData: { openid: string; accessToken: string }): Promise<ApiResponse<LoginResponse>> {
  try {
    const result = await getCloudObject().appWechatLogin(authData)
    if (result && result.token) {
      return {
        code: 0,
        msg: 'success',
        data: {
          token: result.token,
          tokenExpired: result.tokenExpired,
          userInfo: normalizeUserInfo(result.userInfo)
        }
      }
    }
    return { code: -1, msg: result?.message || result?.msg || '微信登录失败', data: null as any }
  } catch (error: any) {
    return { code: error.code || -1, msg: error.message || '微信登录失败', data: null as any }
  }
}

export async function appleLogin(authData: { openid: string; email?: string; fullName?: string }): Promise<ApiResponse<LoginResponse>> {
  try {
    const result = await getCloudObject().appleLogin(authData)
    if (result && result.token) {
      return {
        code: 0,
        msg: 'success',
        data: {
          token: result.token,
          tokenExpired: result.tokenExpired,
          userInfo: normalizeUserInfo(result.userInfo)
        }
      }
    }
    return { code: -1, msg: result?.message || result?.msg || 'Apple 登录失败', data: null as any }
  } catch (error: any) {
    return { code: error.code || -1, msg: error.message || 'Apple 登录失败', data: null as any }
  }
}

export async function getProfile(): Promise<ApiResponse<UserInfo>> {
  try {
    const result = await getCloudObject().getProfile()
    if (result && result.code === 0 && result.data) {
      return {
        code: 0,
        msg: 'success',
        data: normalizeUserInfo(result.data)
      }
    }
    return { code: result?.code || -1, msg: result?.msg || '获取用户信息失败', data: null as any }
  } catch (error: any) {
    return { code: error.code || -1, msg: error.message || '获取用户信息失败', data: null as any }
  }
}

export async function updateProfile(params: UpdateProfileParams): Promise<ApiResponse<Partial<UserInfo>>> {
  try {
    const result = await getCloudObject().updateProfile(params)
    if (result && result.code === 0) {
      return { code: 0, msg: 'success', data: result.data || params }
    }
    return { code: result?.code || -1, msg: result?.msg || '更新失败', data: null as any }
  } catch (error: any) {
    return { code: error.code || -1, msg: error.message || '更新失败', data: null as any }
  }
}

export async function logout(): Promise<ApiResponse<null>> {
  try {
    await getCloudObject().logout()
  } catch (e) {
    // ignore - still clear local state
  }
  return { code: 0, msg: 'success', data: null }
}

export async function deleteAccount(): Promise<ApiResponse<null>> {
  try {
    const result = await getCloudObject().deleteAccount()
    if (result && result.code === 0) {
      return { code: 0, msg: result.msg || '账号已注销', data: null }
    }
    return { code: result?.code || -1, msg: result?.msg || '注销失败', data: null }
  } catch (error: any) {
    return { code: error.code || -1, msg: error.message || '注销失败', data: null }
  }
}

export async function uploadAvatar(filePath: string): Promise<ApiResponse<{ url: string }>> {
  return new Promise((resolve) => {
    uniCloud.uploadFile({
      filePath,
      cloudPath: `avatar/${Date.now()}_${Math.random().toString(36).slice(2, 10)}.jpg`,
      success: (res: any) => {
        if (res.fileID && res.fileID.startsWith('cloud://') && uniCloud.getTempFileURL) {
          uniCloud.getTempFileURL({
            fileList: [res.fileID],
            success: (urlRes: any) => {
              const url = urlRes?.fileList?.[0]?.tempFileURL || res.fileID
              resolve({ code: 0, msg: 'success', data: { url } })
            },
            fail: () => resolve({ code: 0, msg: 'success', data: { url: res.fileID } })
          })
        } else {
          resolve({ code: 0, msg: 'success', data: { url: res.fileID } })
        }
      },
      fail: (error: any) => {
        resolve({ code: -1, msg: error.errMsg || '上传失败', data: null as any })
      }
    })
  })
}
