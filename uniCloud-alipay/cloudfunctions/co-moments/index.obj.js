'use strict';
const db = uniCloud.database();
const dbCmd = db.command;

// 显式传入 cloudObject 上下文，彻底修复原代码 this 绑定丢失导致永久 401 的 Bug
async function getContextFromToken(ctx) {
  try {
    const token = ctx && typeof ctx.getUniIdToken === 'function'
      ? ctx.getUniIdToken()
      : null;
    if (!token) return { uid: null };

    const userRes = await db.collection('uni-id-users')
      .where({ token: token, tokenExpired: dbCmd.gt(Date.now()), isDeleted: dbCmd.neq(true) })
      .field({ _id: true })
      .limit(1)
      .get();

    if (!userRes.data || !userRes.data.length) return { uid: null };
    return { uid: userRes.data[0]._id };
  } catch (e) {
    return { uid: null };
  }
}

async function isFamilyMember(uid, familyId) {
  const res = await db.collection('familyMember')
    .where({ familyId, userId: uid, isDeleted: false })
    .limit(1)
    .get();
  return !!(res.data && res.data.length > 0);
}

module.exports = {
  async getMoments(familyId, page, pageSize) {
    try {
      const { uid } = await getContextFromToken(this);
      if (!uid) return { code: 401, msg: '未登录' };
      if (!familyId) return { code: 400, msg: 'familyId不能为空' };

      if (!(await isFamilyMember(uid, familyId))) {
        return { code: 403, msg: '不是家族成员' };
      }

      page = Math.max(1, parseInt(page) || 1);
      pageSize = Math.min(50, Math.max(1, parseInt(pageSize) || 20));
      const skip = (page - 1) * pageSize;

      const [momentsRes, countRes] = await Promise.all([
        db.collection('moments')
          .where({ familyId, isDeleted: false })
          .orderBy('createTime', 'desc')
          .skip(skip)
          .limit(pageSize)
          .get(),
        db.collection('moments')
          .where({ familyId, isDeleted: false })
          .count()
      ]);

      const rawMoments = momentsRes.data || [];
      const momentIds = rawMoments.map(m => m._id);

      // 批量查询点赞记录和评论（消除 N+1 查询）
      const [likesRes, commentsRes] = momentIds.length > 0
        ? await Promise.all([
            db.collection('momentsLike')
              .where({ momentId: dbCmd.in(momentIds), userId: uid })
              .get(),
            db.collection('momentsComment')
              .where({ momentId: dbCmd.in(momentIds), isDeleted: false })
              .orderBy('createTime', 'asc')
              .limit(200)
              .get()
          ])
        : [{ data: [] }, { data: [] }];

      const likedSet = new Set((likesRes.data || []).map(l => l.momentId));

      // 收集所有涉及的用户 ID（动态作者 + 评论作者）
      const userIdSet = new Set();
      rawMoments.forEach(m => m.authorId && userIdSet.add(m.authorId));
      (commentsRes.data || []).forEach(c => c.authorId && userIdSet.add(c.authorId));

      const userMap = {};
      const userIds = Array.from(userIdSet);
      if (userIds.length > 0) {
        const usersRes = await db.collection('uni-id-users')
          .where({ _id: dbCmd.in(userIds) })
          .field({ _id: true, nickname: true, avatar: true })
          .get();
        (usersRes.data || []).forEach(u => {
          userMap[u._id] = { nickname: u.nickname || '家族成员', avatar: u.avatar || '' };
        });
      }

      const commentMap = {};
      (commentsRes.data || []).forEach(c => {
        if (!commentMap[c.momentId]) commentMap[c.momentId] = [];
        commentMap[c.momentId].push({
          _id: c._id,
          authorId: c.authorId,
          authorName: (userMap[c.authorId] && userMap[c.authorId].nickname) || '家族成员',
          content: c.content,
          createTime: c.createTime
        });
      });

      const moments = rawMoments.map(moment => ({
        _id: moment._id,
        familyId: moment.familyId,
        authorId: moment.authorId,
        author: userMap[moment.authorId] || { nickname: '家族成员', avatar: '' },
        content: moment.content,
        images: moment.images || [],
        location: moment.location,
        likeCount: moment.likeCount || 0,
        commentCount: moment.commentCount || 0,
        commentList: commentMap[moment._id] || [],
        isLiked: likedSet.has(moment._id),
        createTime: moment.createTime,
        updateTime: moment.updateTime
      }));

      return {
        code: 0,
        msg: 'success',
        data: {
          list: moments,
          total: countRes.total || moments.length,
          page,
          pageSize,
          hasMore: skip + moments.length < (countRes.total || 0)
        }
      };
    } catch (e) {
      console.error('getMoments error:', e);
      return { code: 500, msg: '获取朋友圈失败', error: e.message };
    }
  },

  async publishMoment(data) {
    try {
      const { uid } = await getContextFromToken(this);
      if (!uid) return { code: 401, msg: '未登录' };

      const { familyId, content, images, location } = data || {};
      if (!familyId) return { code: 400, msg: 'familyId不能为空' };
      if ((!content || !content.trim()) && (!images || images.length === 0)) {
        return { code: 400, msg: '动态内容或图片不能为空' };
      }
      if (content && content.length > 500) return { code: 400, msg: '动态内容最多500字' };
      if (images && images.length > 9) return { code: 400, msg: '最多上传9张图片' };

      if (!(await isFamilyMember(uid, familyId))) {
        return { code: 403, msg: '不是家族成员' };
      }

      let locationData = null;
      if (location) {
        if (typeof location === 'string' && location.trim()) {
          locationData = location.trim();
        } else if (typeof location === 'object' && location.address) {
          locationData = location.address;
        }
      }

      const now = Date.now();
      const momentData = {
        familyId,
        authorId: uid,
        content: content ? content.trim() : '',
        images: Array.isArray(images) ? images : [],
        location: locationData,
        likeCount: 0,
        commentCount: 0,
        createTime: now,
        updateTime: now,
        isDeleted: false
      };

      const momentRes = await db.collection('moments').add(momentData);
      return { code: 0, msg: 'success', data: { momentId: momentRes.id } };
    } catch (e) {
      console.error('publishMoment error:', e);
      return { code: 500, msg: '发布动态失败', error: e.message };
    }
  },

  async likeMoment(momentId) {
    try {
      const { uid } = await getContextFromToken(this);
      if (!uid) return { code: 401, msg: '未登录' };
      if (!momentId) return { code: 400, msg: 'momentId不能为空' };

      const momentRes = await db.collection('moments').doc(momentId).get();
      if (!momentRes.data || !momentRes.data.length) return { code: 404, msg: '动态不存在' };
      const moment = momentRes.data[0];
      if (moment.isDeleted) return { code: 404, msg: '动态已删除' };

      if (!(await isFamilyMember(uid, moment.familyId))) {
        return { code: 403, msg: '无权操作非本家族动态' };
      }

      const existingLikeRes = await db.collection('momentsLike')
        .where({ momentId, userId: uid }).get();

      if (existingLikeRes.data && existingLikeRes.data.length > 0) {
        await db.collection('momentsLike').doc(existingLikeRes.data[0]._id).remove();
        const nextCount = Math.max(0, (moment.likeCount || 1) - 1);
        await db.collection('moments').doc(momentId).update({ likeCount: nextCount, updateTime: Date.now() });
        return { code: 0, msg: 'success', data: { liked: false, likeCount: nextCount } };
      }

      await db.collection('momentsLike').add({ momentId, userId: uid, createTime: Date.now() });
      await db.collection('moments').doc(momentId).update({ likeCount: dbCmd.inc(1), updateTime: Date.now() });
      return { code: 0, msg: 'success', data: { liked: true, likeCount: (moment.likeCount || 0) + 1 } };
    } catch (e) {
      console.error('likeMoment error:', e);
      return { code: 500, msg: '点赞失败', error: e.message };
    }
  },

  async commentMoment(data) {
    try {
      const { uid } = await getContextFromToken(this);
      if (!uid) return { code: 401, msg: '未登录' };

      const { momentId, content } = data || {};
      if (!momentId) return { code: 400, msg: 'momentId不能为空' };
      if (!content || !content.trim()) return { code: 400, msg: '评论不能为空' };
      if (content.length > 200) return { code: 400, msg: '评论最多200字' };

      const momentRes = await db.collection('moments').doc(momentId).get();
      if (!momentRes.data || !momentRes.data.length || momentRes.data[0].isDeleted) {
        return { code: 404, msg: '动态不存在' };
      }

      if (!(await isFamilyMember(uid, momentRes.data[0].familyId))) {
        return { code: 403, msg: '无权评论非本家族动态' };
      }

      const commentData = {
        momentId,
        authorId: uid,
        content: content.trim(),
        replyTo: null,
        replyToAuthor: null,
        createTime: Date.now(),
        isDeleted: false
      };

      const commentRes = await db.collection('momentsComment').add(commentData);
      await db.collection('moments').doc(momentId).update({ commentCount: dbCmd.inc(1), updateTime: Date.now() });

      return { code: 0, msg: 'success', data: { commentId: commentRes.id } };
    } catch (e) {
      console.error('commentMoment error:', e);
      return { code: 500, msg: '评论失败', error: e.message };
    }
  },

  async deleteMoment(momentId) {
    try {
      const { uid } = await getContextFromToken(this);
      if (!uid) return { code: 401, msg: '未登录' };
      if (!momentId) return { code: 400, msg: 'momentId不能为空' };

      const momentRes = await db.collection('moments').doc(momentId).get();
      if (!momentRes.data || !momentRes.data.length) return { code: 404, msg: '动态不存在' };
      const moment = momentRes.data[0];
      if (moment.isDeleted) return { code: 404, msg: '动态已删除' };
      if (moment.authorId !== uid) return { code: 403, msg: '只能删除自己的动态' };

      await db.collection('moments').doc(momentId).update({ isDeleted: true, updateTime: Date.now() });
      return { code: 0, msg: 'success', data: { momentId } };
    } catch (e) {
      console.error('deleteMoment error:', e);
      return { code: 500, msg: '删除失败', error: e.message };
    }
  },

  // 举报不良动态（App Store UGC 审核与微信小程序内容合规必备）
  async reportMoment(data) {
    try {
      const { uid } = await getContextFromToken(this);
      if (!uid) return { code: 401, msg: '未登录' };

      const { momentId, reason } = data || {};
      if (!momentId) return { code: 400, msg: 'momentId不能为空' };

      await db.collection('contentReport').add({
        targetType: 'moment',
        targetId: momentId,
        reporterId: uid,
        reason: (reason || '违规或不适内容').slice(0, 200),
        status: 'pending',
        createTime: Date.now()
      });

      return { code: 0, msg: '举报已提交，我们会尽快核实处理' };
    } catch (e) {
      console.error('reportMoment error:', e);
      return { code: 500, msg: '举报提交失败', error: e.message };
    }
  },

  async getMomentDetail(momentId) {
    try {
      const { uid } = await getContextFromToken(this);
      if (!uid) return { code: 401, msg: '未登录' };
      if (!momentId) return { code: 400, msg: 'momentId不能为空' };

      const momentRes = await db.collection('moments').doc(momentId).get();
      if (!momentRes.data || !momentRes.data.length) return { code: 404, msg: '动态不存在' };
      const moment = momentRes.data[0];
      if (moment.isDeleted) return { code: 404, msg: '动态已删除' };

      if (!(await isFamilyMember(uid, moment.familyId))) {
        return { code: 403, msg: '无权查看非本家族动态' };
      }

      const [authorRes, isLikedRes, commentsRes] = await Promise.all([
        db.collection('uni-id-users').where({ _id: moment.authorId })
          .field({ _id: true, nickname: true, avatar: true }).get(),
        db.collection('momentsLike').where({ momentId, userId: uid }).get(),
        db.collection('momentsComment')
          .where({ momentId, isDeleted: false }).orderBy('createTime', 'asc').get()
      ]);

      const author = (authorRes.data && authorRes.data[0]) || {};
      const commentAuthorIds = Array.from(new Set((commentsRes.data || []).map(c => c.authorId)));
      const commentAuthorMap = {};
      if (commentAuthorIds.length > 0) {
        const usersRes = await db.collection('uni-id-users')
          .where({ _id: dbCmd.in(commentAuthorIds) })
          .field({ _id: true, nickname: true, avatar: true }).get();
        (usersRes.data || []).forEach(u => {
          commentAuthorMap[u._id] = { nickname: u.nickname || '', avatar: u.avatar || '' };
        });
      }

      const comments = (commentsRes.data || []).map(c => ({
        _id: c._id,
        momentId: c.momentId,
        authorId: c.authorId,
        author: commentAuthorMap[c.authorId] || {},
        authorName: (commentAuthorMap[c.authorId] && commentAuthorMap[c.authorId].nickname) || '家族成员',
        content: c.content,
        createTime: c.createTime
      }));

      return {
        code: 0,
        msg: 'success',
        data: {
          moment: {
            _id: moment._id,
            familyId: moment.familyId,
            authorId: moment.authorId,
            author,
            content: moment.content,
            images: moment.images || [],
            location: moment.location,
            likeCount: moment.likeCount || 0,
            commentCount: moment.commentCount || 0,
            isLiked: isLikedRes.data.length > 0,
            createTime: moment.createTime,
            updateTime: moment.updateTime
          },
          comments
        }
      };
    } catch (e) {
      console.error('getMomentDetail error:', e);
      return { code: 500, msg: '获取动态失败', error: e.message };
    }
  }
};
