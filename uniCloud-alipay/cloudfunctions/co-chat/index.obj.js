'use strict';
const db = uniCloud.database();
const dbCmd = db.command;

async function getContextFromToken(ctx) {
  try {
    const token = ctx && typeof ctx.getUniIdToken === 'function'
      ? ctx.getUniIdToken()
      : null;
    if (!token) return { uid: null };

    const userRes = await db.collection('uni-id-users')
      .where({
        token: token,
        tokenExpired: dbCmd.gt(Date.now()),
        isDeleted: dbCmd.neq(true)
      })
      .field({ _id: true })
      .limit(1)
      .get();

    if (!userRes.data || userRes.data.length === 0) {
      return { uid: null };
    }
    return { uid: userRes.data[0]._id };
  } catch (e) {
    return { uid: null };
  }
}

module.exports = {
  async getConversations(page, pageSize) {
    try {
      const { uid } = await getContextFromToken(this);
      if (!uid) return { code: 401, msg: '未登录' };

      page = Math.max(1, parseInt(page) || 1);
      pageSize = Math.min(50, Math.max(1, parseInt(pageSize) || 20));
      const skip = (page - 1) * pageSize;

      const conversationsRes = await db.collection('chatConversation')
        .where({ isDeleted: false, 'members.userId': uid })
        .field({ _id: true, type: true, name: true, avatar: true, members: true, lastMessage: true, unreadCount: true, updateTime: true })
        .orderBy('updateTime', 'desc')
        .skip(skip)
        .limit(pageSize)
        .get();

      const rawList = conversationsRes.data || [];

      // 为私聊会话批量补齐对方昵称和头像
      const peerIds = new Set();
      rawList.forEach(conv => {
        if (conv.type === 'private' && Array.isArray(conv.members)) {
          const peer = conv.members.find(m => m.userId !== uid);
          if (peer && peer.userId) peerIds.add(peer.userId);
        }
      });

      const userMap = {};
      if (peerIds.size > 0) {
        const usersRes = await db.collection('uni-id-users')
          .where({ _id: dbCmd.in(Array.from(peerIds)) })
          .field({ _id: true, nickname: true, avatar: true })
          .get();
        (usersRes.data || []).forEach(u => {
          userMap[u._id] = u;
        });
      }

      const conversations = rawList.map(conv => {
        const unreadCount = (conv.unreadCount && conv.unreadCount[uid]) || 0;
        let name = conv.name || '';
        let avatar = conv.avatar || '';

        if (conv.type === 'private' && Array.isArray(conv.members)) {
          const peer = conv.members.find(m => m.userId !== uid);
          const peerUser = peer && userMap[peer.userId];
          if (peerUser) {
            name = peerUser.nickname || name || '家族成员';
            avatar = peerUser.avatar || avatar;
          }
        }

        return {
          _id: conv._id,
          type: conv.type,
          name,
          avatar,
          members: conv.members,
          lastMessage: conv.lastMessage,
          unreadCount,
          updateTime: conv.updateTime
        };
      });

      return { code: 0, msg: 'success', data: { list: conversations, page, pageSize, hasMore: conversations.length === pageSize } };
    } catch (e) {
      console.error('getConversations error:', e);
      return { code: 500, msg: '获取会话列表失败', error: e.message };
    }
  },

  async getMessages(conversationId, page, pageSize) {
    try {
      const { uid } = await getContextFromToken(this);
      if (!uid) return { code: 401, msg: '未登录' };
      if (!conversationId) return { code: 400, msg: 'conversationId不能为空' };

      page = Math.max(1, parseInt(page) || 1);
      pageSize = Math.min(100, Math.max(1, parseInt(pageSize) || 50));

      const conversationRes = await db.collection('chatConversation').doc(conversationId).get();
      if (!conversationRes.data || conversationRes.data.length === 0) return { code: 404, msg: '会话不存在' };

      const conversation = conversationRes.data[0];
      if (conversation.isDeleted) return { code: 404, msg: '会话已删除' };
      if (!conversation.members.some(m => m.userId === uid)) return { code: 403, msg: '无权访问该会话' };

      const skip = (page - 1) * pageSize;
      const messagesRes = await db.collection('chatMessage')
        .where({ conversationId, isDeleted: false })
        .orderBy('createTime', 'desc')
        .skip(skip)
        .limit(pageSize)
        .get();

      const rawMessages = (messagesRes.data || []).reverse();

      // 批量补齐发送者昵称和头像
      const senderIds = Array.from(new Set(rawMessages.map(m => m.senderId).filter(Boolean)));
      const userMap = {};
      if (senderIds.length > 0) {
        const usersRes = await db.collection('uni-id-users')
          .where({ _id: dbCmd.in(senderIds) })
          .field({ _id: true, nickname: true, avatar: true })
          .get();
        (usersRes.data || []).forEach(u => {
          userMap[u._id] = u;
        });
      }

      const messages = rawMessages.map(m => ({
        ...m,
        senderName: (userMap[m.senderId] && userMap[m.senderId].nickname) || '家族成员',
        senderAvatar: (userMap[m.senderId] && userMap[m.senderId].avatar) || ''
      }));

      return { code: 0, msg: 'success', data: { list: messages, page, pageSize, hasMore: messages.length === pageSize } };
    } catch (e) {
      console.error('getMessages error:', e);
      return { code: 500, msg: '获取消息失败', error: e.message };
    }
  },

  async sendMessage(data) {
    try {
      const { uid } = await getContextFromToken(this);
      if (!uid) return { code: 401, msg: '未登录' };

      const { conversationId, type, content } = data || {};
      if (!conversationId) return { code: 400, msg: 'conversationId不能为空' };

      const conversationRes = await db.collection('chatConversation').doc(conversationId).get();
      if (!conversationRes.data || conversationRes.data.length === 0) return { code: 404, msg: '会话不存在' };

      const conversation = conversationRes.data[0];
      if (conversation.isDeleted) return { code: 404, msg: '会话已删除' };
      if (!conversation.members.some(m => m.userId === uid)) return { code: 403, msg: '不是会话成员' };

      if (!type || !['text', 'image', 'location'].includes(type)) return { code: 400, msg: '无效的消息类型' };
      if (!content || (typeof content === 'string' && !content.trim())) {
        return { code: 400, msg: '消息内容不能为空' };
      }

      const now = Date.now();
      // 修复原代码 image/location 消息内容被置空的 Bug
      const normalizedContent = typeof content === 'string' ? content.trim() : JSON.stringify(content);

      const messageData = {
        conversationId,
        senderId: uid,
        type,
        content: normalizedContent,
        fileID: type === 'image' ? normalizedContent : '',
        createTime: now,
        isRead: false,
        isDeleted: false
      };

      const messageRes = await db.collection('chatMessage').add(messageData);

      const previewText = type === 'text'
        ? normalizedContent.slice(0, 60)
        : (type === 'image' ? '[图片]' : '[位置]');

      const lastMessage = {
        content: previewText,
        type,
        senderId: uid,
        createTime: now
      };

      const updateData = { lastMessage, updateTime: now };
      const otherMembers = conversation.members.filter(m => m.userId !== uid);
      otherMembers.forEach(m => {
        if (m.userId) {
          updateData['unreadCount.' + m.userId] = dbCmd.inc(1);
        }
      });

      await db.collection('chatConversation').doc(conversationId).update(updateData);

      return { code: 0, msg: 'success', data: { messageId: messageRes.id } };
    } catch (e) {
      console.error('sendMessage error:', e);
      return { code: 500, msg: '发送消息失败', error: e.message };
    }
  },

  // 创建或打开与某位同族成员的私聊
  async getOrCreatePrivateChat(targetUserId) {
    try {
      const { uid } = await getContextFromToken(this);
      if (!uid) return { code: 401, msg: '未登录' };
      if (!targetUserId || targetUserId === uid) return { code: 400, msg: '无效的聊天对象' };

      // 查找是否已有私聊会话
      const existRes = await db.collection('chatConversation')
        .where({
          type: 'private',
          isDeleted: false,
          'members.userId': dbCmd.all([uid, targetUserId])
        })
        .limit(1)
        .get();

      const targetRes = await db.collection('uni-id-users')
        .doc(targetUserId)
        .field({ nickname: true, avatar: true })
        .get();
      const targetUser = (targetRes.data && targetRes.data[0]) || {};

      if (existRes.data && existRes.data.length > 0) {
        return {
          code: 0,
          msg: 'success',
          data: {
            conversationId: existRes.data[0]._id,
            name: targetUser.nickname || '家族成员',
            avatar: targetUser.avatar || ''
          }
        };
      }

      const now = Date.now();
      const convRes = await db.collection('chatConversation').add({
        type: 'private',
        name: targetUser.nickname || '家族成员',
        avatar: targetUser.avatar || '',
        members: [
          { userId: uid, joinTime: now },
          { userId: targetUserId, joinTime: now }
        ],
        lastMessage: null,
        unreadCount: {},
        createTime: now,
        updateTime: now,
        isDeleted: false
      });

      return {
        code: 0,
        msg: 'success',
        data: {
          conversationId: convRes.id,
          name: targetUser.nickname || '家族成员',
          avatar: targetUser.avatar || ''
        }
      };
    } catch (e) {
      console.error('getOrCreatePrivateChat error:', e);
      return { code: 500, msg: '发起私聊失败', error: e.message };
    }
  },

  // 创建家族群聊（同时兼容 createGroupChat 与 createGroup 两个方法名）
  async createGroupChat(data) {
    return this.createGroup(data);
  },

  async createGroup(data) {
    try {
      const { uid } = await getContextFromToken(this);
      if (!uid) return { code: 401, msg: '未登录' };

      const { familyId, name, memberIds } = data || {};
      if (!name || !name.trim()) return { code: 400, msg: '群名不能为空' };

      const now = Date.now();
      let userIdSet = new Set([uid]);

      if (familyId) {
        const familyMemberRes = await db.collection('familyMember')
          .where({ familyId, userId: uid, isDeleted: false }).get();
        if (!familyMemberRes.data || !familyMemberRes.data.length) {
          return { code: 403, msg: '不是家族成员' };
        }

        const allMembersRes = await db.collection('familyMember')
          .where({ familyId, isDeleted: false }).field({ userId: true }).get();
        (allMembersRes.data || []).forEach(m => {
          if (m.userId) userIdSet.add(m.userId);
        });
      }

      if (Array.isArray(memberIds)) {
        memberIds.forEach(id => id && userIdSet.add(id));
      }

      const members = Array.from(userIdSet).map(userId => ({ userId, joinTime: now }));

      const conversationRes = await db.collection('chatConversation').add({
        type: 'group',
        familyId: familyId || '',
        name: name.trim(),
        members,
        lastMessage: {
          content: '群聊已创建',
          type: 'text',
          senderId: uid,
          createTime: now
        },
        unreadCount: {},
        createTime: now,
        updateTime: now,
        isDeleted: false
      });

      return { code: 0, msg: 'success', data: { conversationId: conversationRes.id, memberCount: members.length } };
    } catch (e) {
      console.error('createGroup error:', e);
      return { code: 500, msg: '创建群聊失败', error: e.message };
    }
  },

  async markAsRead(conversationId) {
    try {
      const { uid } = await getContextFromToken(this);
      if (!uid) return { code: 401, msg: '未登录' };
      if (!conversationId) return { code: 400, msg: 'conversationId不能为空' };

      const conversationRes = await db.collection('chatConversation').doc(conversationId).get();
      if (!conversationRes.data || !conversationRes.data.length) return { code: 404, msg: '会话不存在' };
      const conversation = conversationRes.data[0];
      if (conversation.isDeleted) return { code: 404, msg: '会话已删除' };
      if (!conversation.members.some(m => m.userId === uid)) return { code: 403, msg: '无权操作' };

      await db.collection('chatConversation').doc(conversationId).update({ ['unreadCount.' + uid]: 0 });
      await db.collection('chatMessage')
        .where({ conversationId, senderId: dbCmd.neq(uid), isRead: false })
        .update({ isRead: true });

      return { code: 0, msg: 'success', data: { conversationId } };
    } catch (e) {
      console.error('markAsRead error:', e);
      return { code: 500, msg: '标记已读失败', error: e.message };
    }
  }
};
