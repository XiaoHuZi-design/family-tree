import { USE_MOCK } from '@/utils/mock-config'
import mockFamily from './co-family'
import mockMoments from './co-moments'
import mockChat from './co-chat'
import mockUser from './co-user'

const mockMap: Record<string, any> = {
  'co-family': mockFamily,
  'co-moments': mockMoments,
  'co-chat': mockChat,
  'co-user': mockUser
}

export function setupMock() {
  if (!USE_MOCK) return

  const originalImportObject = uniCloud.importObject.bind(uniCloud)

  uniCloud.importObject = function (cloudName: string, options?: any) {
    if (mockMap[cloudName]) {
      return mockMap[cloudName]
    }
    return originalImportObject(cloudName, options)
  }

  // Mock 上传文件：直接回传本地临时路径，便于前端实时预览图片
  if (uniCloud.uploadFile) {
    uniCloud.uploadFile = function (options: any) {
      const result = { fileID: options.filePath || ('mock_file_' + Date.now() + '.jpg') }
      options.success && options.success(result as any)
      return { promise: Promise.resolve(result) } as any
    }
  }

  // 初始化本地测试态
  if (!uni.getStorageSync('uni_id_token')) {
    uni.setStorageSync('uni_id_token', 'mock_token_dev')
    uni.setStorageSync('uni_id_token_expired', Date.now() + 7 * 86400000)
  }
  if (!uni.getStorageSync('userInfo')) {
    uni.setStorageSync('userInfo', {
      _id: 'm6',
      nickname: '张小明',
      avatar: '',
      phone: '15800006666',
      role: 'admin',
      familyId: 'f1',
      familyIds: ['f1'],
      familyName: '张氏家族'
    })
  }
  if (!uni.getStorageSync('currentFamilyId')) {
    uni.setStorageSync('currentFamilyId', 'f1')
  }

  console.log('[Mock] 已启用，所有云函数调用将使用本地数据（上线前请在 utils/mock-config.ts 中将 USE_MOCK 改为 false）')
}
