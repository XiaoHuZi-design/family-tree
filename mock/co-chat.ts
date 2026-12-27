import { mockConversations, mockMessages, mockMembers } from './data'
import { mockDelay } from '@/utils/mock-config'

let conversations = [...mockConversations]

export default {
  async getConversations() {
    await mockDelay()
    const list = conversations.map(c => ({
      _id: c._id,
      type: c.type,
      name: c.name,
      avatar: c.avatar,
      members: c.members,
      lastMessage: { content: c.lastMessage },
      updateTime: c.lastMessageTime,
      unreadCount: c.unread
    }))
    return { code: 0, msg: 'success', data: { list } }
  },

  async getMessages(conversationId: string, page = 1, pageSize = 50) {
    await mockDelay()
    const msgs = mockMessages[conversationId] || []
    return { code: 0, msg: 'success', data: { list: msgs } }
  },

  async sendMessage(data: any) {
    await mockDelay()
    const msgId = 'msg_' + Date.now()
    const conv = conversations.find(c => c._id === data.conversationId)
    const preview = data.type === 'text' ? data.content : (data.type === 'image' ? '[图片]' : '[位置]')
    if (conv) {
      conv.lastMessage = preview
      conv.lastMessageTime = Date.now()
    }
    if (!mockMessages[data.conversationId]) {
      mockMessages[data.conversationId] = []
    }
    mockMessages[data.conversationId].push({
      _id: msgId,
      conversationId: data.conversationId,
      type: data.type || 'text',
      content: data.content,
      senderId: 'm6',
      senderName: '张小明',
      senderAvatar: '',
      createTime: Date.now()
    })
    return { code: 0, msg: 'success', data: { messageId: msgId } }
  },

  async getOrCreatePrivateChat(targetUserId: string) {
    await mockDelay()
    const existing = conversations.find(c => c.type === 'private' && c.members.includes(targetUserId))
    if (existing) {
      return { code: 0, msg: 'success', data: { conversationId: existing._id, name: existing.name, avatar: existing.avatar } }
    }
    const target = mockMembers.find(m => m._id === targetUserId)
    const id = 'c_' + Date.now()
    const name = target?.name || '家族成员'
    conversations.unshift({
      _id: id,
      type: 'private',
      name,
      avatar: '',
      members: ['m6', targetUserId],
      lastMessage: '',
      lastMessageTime: Date.now(),
      unread: 0
    })
    return { code: 0, msg: 'success', data: { conversationId: id, name, avatar: '' } }
  },

  async createGroupChat(data: any) {
    return this.createGroup(data)
  },

  async createGroup(data: any) {
    await mockDelay()
    const id = 'c_' + Date.now()
    conversations.unshift({
      _id: id,
      type: 'group',
      name: data.name || '新群聊',
      avatar: '',
      members: data.memberIds || ['m6'],
      lastMessage: '群聊已创建',
      lastMessageTime: Date.now(),
      unread: 0
    })
    return { code: 0, msg: 'success', data: { conversationId: id } }
  },

  async markAsRead(conversationId: string) {
    await mockDelay()
    const conv = conversations.find(c => c._id === conversationId)
    if (conv) conv.unread = 0
    return { code: 0, msg: 'success' }
  },

  async getUnreadCount() {
    await mockDelay()
    const total = conversations.reduce((sum, c) => sum + c.unread, 0)
    return { code: 0, msg: 'success', data: { total } }
  }
}
