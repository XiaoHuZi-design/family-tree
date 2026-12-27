import { mockMoments, MockMoment, mockMembers } from './data'
import { mockDelay } from '@/utils/mock-config'

let moments = [...mockMoments]
const likes: Record<string, string[]> = {
  mt2: ['m6'],
  mt5: ['m6']
}
const commentsMap: Record<string, Array<{ _id: string; authorId: string; authorName: string; content: string; createTime: number }>> = {
  mt1: [
    { _id: 'cmt1', authorId: 'm3', authorName: '张建国', content: '辛苦了小明，今年清明我也回去一趟', createTime: Date.now() - 3000000 }
  ],
  mt2: [
    { _id: 'cmt2', authorId: 'm6', authorName: '张小明', content: '收到，大家有老照片都可以发到朋友圈里！', createTime: Date.now() - 80000000 }
  ]
}

export default {
  async getMoments(familyId: string, page = 1, pageSize = 20) {
    await mockDelay()
    const active = moments.filter(m => !m.isDeleted)
    const start = (page - 1) * pageSize
    const slice = active.slice(start, start + pageSize)
    const list = slice.map(m => {
      const authorMember = mockMembers.find(mm => mm._id === m.authorId)
      return {
        ...m,
        author: { nickname: authorMember?.name || m.author?.nickname || '未知', avatar: authorMember?.avatar || '' },
        isLiked: (likes[m._id] || []).includes('m6'),
        commentList: commentsMap[m._id] || []
      }
    })
    return {
      code: 0,
      msg: 'success',
      data: {
        list,
        total: active.length,
        page,
        pageSize,
        hasMore: start + slice.length < active.length
      }
    }
  },

  async publishMoment(data: any) {
    await mockDelay()
    const id = 'mt' + (moments.length + 1) + '_' + Date.now()
    const authorMember = mockMembers.find(m => m._id === 'm6')
    const newMoment: MockMoment = {
      _id: id,
      familyId: data.familyId || 'f1',
      authorId: 'm6',
      author: { nickname: authorMember?.name || '张小明', avatar: '' },
      content: data.content || '',
      images: data.images || [],
      location: data.location || null,
      likeCount: 0,
      commentCount: 0,
      isLiked: false,
      createTime: Date.now(),
      updateTime: Date.now(),
      isDeleted: false
    }
    moments.unshift(newMoment)
    return { code: 0, msg: 'success', data: { momentId: id } }
  },

  async likeMoment(momentId: string) {
    await mockDelay()
    const m = moments.find(x => x._id === momentId)
    if (!m) return { code: 404, msg: '动态不存在' }

    if (!likes[momentId]) likes[momentId] = []
    const idx = likes[momentId].indexOf('m6')
    if (idx >= 0) {
      likes[momentId].splice(idx, 1)
      m.likeCount = Math.max(0, m.likeCount - 1)
      return { code: 0, msg: 'success', data: { liked: false, likeCount: m.likeCount } }
    } else {
      likes[momentId].push('m6')
      m.likeCount += 1
      return { code: 0, msg: 'success', data: { liked: true, likeCount: m.likeCount } }
    }
  },

  async commentMoment(data: any) {
    await mockDelay()
    const m = moments.find(x => x._id === data.momentId)
    const commentId = 'cmt_' + Date.now()
    if (m) {
      m.commentCount += 1
      if (!commentsMap[m._id]) commentsMap[m._id] = []
      commentsMap[m._id].push({
        _id: commentId,
        authorId: 'm6',
        authorName: '张小明',
        content: data.content,
        createTime: Date.now()
      })
    }
    return { code: 0, msg: 'success', data: { commentId } }
  },

  async deleteMoment(momentId: string) {
    await mockDelay()
    const m = moments.find(x => x._id === momentId)
    if (m) m.isDeleted = true
    return { code: 0, msg: 'success', data: { momentId } }
  },

  async reportMoment(data: any) {
    await mockDelay()
    return { code: 0, msg: '举报已提交，我们会尽快核实处理' }
  },

  async getMomentDetail(momentId: string) {
    await mockDelay()
    const m = moments.find(x => x._id === momentId)
    if (!m) return { code: 404, msg: '动态不存在' }
    const authorMember = mockMembers.find(mm => mm._id === m.authorId)
    return {
      code: 0,
      msg: 'success',
      data: {
        moment: {
          ...m,
          author: { nickname: authorMember?.name || '未知', avatar: '' },
          isLiked: (likes[m._id] || []).includes('m6')
        },
        comments: commentsMap[m._id] || []
      }
    }
  }
}
