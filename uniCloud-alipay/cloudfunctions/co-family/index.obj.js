'use strict';

const db = uniCloud.database();
const dbCmd = db.command;
const { checkLogin, checkFamilyMembership, checkFamilyRole } = require('./utils/permission.js');
const { ROLES, ERROR_CODES, PAGE_SIZE } = require('./utils/constants.js');

const INVITE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/**
 * 亲属关系 → 相对参照人的辈分偏移量
 * 负数表示长辈（往上排），0 表示同辈，正数表示晚辈（往下排）
 */
const RELATION_OFFSET_MAP = {
  // 高祖辈 (-4)
  '高祖父': -4, '高祖母': -4,
  // 曾祖辈 (-3)
  '曾祖父': -3, '曾祖母': -3, '太爷爷': -3, '太奶奶': -3, '外曾祖父': -3, '外曾祖母': -3,
  // 祖辈 (-2)
  '祖父': -2, '祖母': -2, '爷爷': -2, '奶奶': -2, '外公': -2, '外婆': -2, '姥爷': -2, '姥姥': -2,
  '伯祖父': -2, '叔祖父': -2, '姑奶奶': -2, '舅公': -2, '姨奶奶': -2,
  // 父辈 (-1)
  '父亲': -1, '母亲': -1, '爸爸': -1, '妈妈': -1,
  '公公': -1, '婆婆': -1, '岳父': -1, '岳母': -1,
  '伯父': -1, '伯伯': -1, '伯母': -1, '叔叔': -1, '婶婶': -1,
  '姑姑': -1, '姑父': -1, '舅舅': -1, '舅妈': -1, '阿姨': -1, '姨父': -1,
  // 同辈 (0)
  '自己': 0, '族主': 0, '配偶': 0, '丈夫': 0, '妻子': 0, '老婆': 0, '老公': 0,
  '哥哥': 0, '嫂子': 0, '弟弟': 0, '弟媳': 0, '姐姐': 0, '姐夫': 0, '妹妹': 0, '妹夫': 0,
  '堂哥': 0, '堂嫂': 0, '堂弟': 0, '堂弟媳': 0, '堂姐': 0, '堂姐夫': 0, '堂妹': 0, '堂妹夫': 0,
  '表哥': 0, '表嫂': 0, '表弟': 0, '表弟媳': 0, '表姐': 0, '表姐夫': 0, '表妹': 0, '表妹夫': 0,
  // 子辈 (+1)
  '儿子': 1, '儿媳': 1, '女儿': 1, '女婿': 1,
  '侄子': 1, '侄媳': 1, '侄女': 1, '侄女婿': 1,
  '外甥': 1, '外甥媳': 1, '外甥女': 1, '外甥女婿': 1,
  // 孙辈 (+2)
  '孙子': 2, '孙媳': 2, '孙女': 2, '孙女婿': 2,
  '外孙': 2, '外孙女': 2, '侄孙': 2, '侄孙女': 2,
  // 曾孙辈 (+3)
  '曾孙': 3, '曾孙女': 3, '重孙': 3, '重孙女': 3
};

// 直系父/母关系（添加时可自动反挂参照人的 parentId）
const DIRECT_PARENT_RELATIONS = new Set(['父亲', '母亲', '爸爸', '妈妈']);
// 直系子女关系（添加时自动将 parentId 指向参照人）
const DIRECT_CHILD_RELATIONS = new Set(['儿子', '女儿']);
// 亲兄弟姐妹关系（添加时共享参照人的 parentId）
const DIRECT_SIBLING_RELATIONS = new Set(['哥哥', '弟弟', '姐姐', '妹妹']);

function getRelationOffset(relation) {
  if (!relation || typeof relation !== 'string') return null;
  const key = relation.trim();
  if (Object.prototype.hasOwnProperty.call(RELATION_OFFSET_MAP, key)) {
    return RELATION_OFFSET_MAP[key];
  }
  return null;
}

function generateInviteCode(length = 6) {
  let code = '';
  for (let i = 0; i < length; i++) {
    code += INVITE_CHARS[Math.floor(Math.random() * INVITE_CHARS.length)];
  }
  return code;
}

async function generateUniqueInviteCode() {
  for (let i = 0; i < 5; i++) {
    const code = generateInviteCode(6);
    const exist = await db.collection('family')
      .where({ inviteCode: code, isDeleted: false })
      .limit(1)
      .get();
    if (!exist.data || exist.data.length === 0) {
      return code;
    }
  }
  return generateInviteCode(8);
}

/**
 * 全家族辈分自动归一化重排：
 * 确保全族最高长辈永远是第 1 代（generation = 1），往下自然顺延（1, 2, 3, 4, 5...）
 * 例如：原本你在第 1 代，新添了你的“父亲”（算出来是 0 代）→ 全族统一 +1，父亲变第 1 代、你自动变第 2 代！
 */
async function rebalanceFamilyGenerations(familyId) {
  const membersRes = await db.collection('familyMember')
    .where({ familyId, isDeleted: false })
    .field({ _id: true, generation: true })
    .limit(500)
    .get();

  const members = membersRes.data || [];
  if (members.length === 0) return 0;

  let minGen = Infinity;
  for (const m of members) {
    const g = typeof m.generation === 'number' ? m.generation : 1;
    if (g < minGen) minGen = g;
  }

  if (!Number.isFinite(minGen) || minGen === 1) {
    return 0;
  }

  const shift = 1 - minGen;
  const now = Date.now();

  await Promise.all(
    members.map(m => {
      const nextGen = (typeof m.generation === 'number' ? m.generation : 1) + shift;
      return db.collection('familyMember').doc(m._id).update({
        generation: nextGen,
        updateTime: now
      });
    })
  );

  return shift;
}

/**
 * 根据「参照人 + 亲属关系」自动计算目标辈分与建议 parentId
 */
async function resolveKinshipPlacement(familyId, { relativeToMemberId, relation, fallbackGeneration, explicitParentId }) {
  let targetGeneration = typeof fallbackGeneration === 'number' ? fallbackGeneration : 1;
  let parentId = explicitParentId || '';
  let reverseAttachChildId = '';
  let relativeName = '';

  if (relativeToMemberId) {
    const refRes = await db.collection('familyMember').doc(relativeToMemberId).get();
    const refMember = refRes.data && refRes.data[0];
    if (refMember && !refMember.isDeleted && refMember.familyId === familyId) {
      relativeName = refMember.name || '';
      const offset = getRelationOffset(relation);
      if (offset !== null) {
        targetGeneration = (typeof refMember.generation === 'number' ? refMember.generation : 1) + offset;
      }

      // 自动挂接树形父子关系
      if (!parentId) {
        if (DIRECT_CHILD_RELATIONS.has(relation)) {
          parentId = refMember._id;
        } else if (DIRECT_SIBLING_RELATIONS.has(relation) && refMember.parentId) {
          parentId = refMember.parentId;
        } else if (DIRECT_PARENT_RELATIONS.has(relation) && !refMember.parentId) {
          reverseAttachChildId = refMember._id;
        }
      }
    }
  }

  return { targetGeneration, parentId, reverseAttachChildId, relativeName };
}

module.exports = {
  // 创建家族，自动成为族主并生成邀请码
  async createFamily(data) {
    const uid = await checkLogin(this);

    if (!data || typeof data !== 'object') {
      throw ({ code: ERROR_CODES.PARAM_ERROR.code, message: 'data 参数必填' });
    }

    const { familyName, description, coverImage, creatorName } = data;

    if (!familyName || typeof familyName !== 'string' || familyName.trim().length < 2 || familyName.trim().length > 20) {
      throw ({ code: ERROR_CODES.PARAM_ERROR.code, message: '家族名称必填且长度为2-20字符' });
    }

    try {
      const inviteCode = await generateUniqueInviteCode();
      const now = Date.now();
      const cleanName = familyName.trim();

      const familyRes = await db.collection('family').add({
        familyName: cleanName,
        description: description ? String(description).trim() : '',
        ownerId: uid,
        inviteCode,
        memberCount: 1,
        coverImage: coverImage || '',
        createTime: now,
        updateTime: now,
        isDeleted: false
      });

      const familyId = familyRes.id;

      const userRes = await db.collection('uni-id-users').doc(uid).get();
      const user = (userRes.data && userRes.data[0]) || {};

      // 创建者初始为第 1 代，后续添加父母/爷爷等长辈时系统会自动重排（长辈上移、自己顺延）
      await db.collection('familyMember').add({
        familyId,
        userId: uid,
        name: (creatorName && String(creatorName).trim()) || user.nickname || '我',
        generation: 1,
        parentId: '',
        avatar: user.avatar || '',
        gender: user.gender || 0,
        birthday: '',
        relation: '创建人',
        remark: '',
        role: ROLES.OWNER,
        createTime: now,
        updateTime: now,
        isDeleted: false
      });

      await db.collection('uni-id-users').doc(uid).update({
        familyIds: dbCmd.addToSet(familyId),
        updateTime: now
      });

      // 自动创建默认家族大家族群聊
      await db.collection('chatConversation').add({
        type: 'group',
        familyId,
        name: `${cleanName}大家族群`,
        members: [{ userId: uid, joinTime: now }],
        lastMessage: {
          content: '家族群聊已创建，欢迎各位家人！',
          type: 'text',
          senderId: uid,
          createTime: now
        },
        unreadCount: {},
        createTime: now,
        updateTime: now,
        isDeleted: false
      });

      return { code: 0, msg: 'success', data: { familyId, familyName: cleanName, inviteCode } };
    } catch (e) {
      throw ({ code: e.code || ERROR_CODES.DB_ERROR.code, message: e.message || ERROR_CODES.DB_ERROR.message });
    }
  },

  // 通过邀请码预览家族与成员列表（亲友加入前用于选择“认领已有卡片”或“选择我是谁的亲戚”）
  async previewFamilyByCode(inviteCode) {
    const uid = await checkLogin(this);
    if (!inviteCode || typeof inviteCode !== 'string' || !inviteCode.trim()) {
      throw ({ code: ERROR_CODES.PARAM_ERROR.code, message: '请输入邀请码' });
    }

    const cleanCode = inviteCode.trim().toUpperCase();

    try {
      const familyRes = await db.collection('family')
        .where({ inviteCode: cleanCode, isDeleted: false })
        .limit(1)
        .get();

      if (!familyRes.data || familyRes.data.length === 0) {
        throw ({ code: ERROR_CODES.FAMILY_NOT_FOUND.code, message: '邀请码无效或家族不存在' });
      }

      const family = familyRes.data[0];
      const membersRes = await db.collection('familyMember')
        .where({ familyId: family._id, isDeleted: false })
        .orderBy('generation', 'asc')
        .orderBy('createTime', 'asc')
        .limit(200)
        .get();

      const members = membersRes.data || [];
      const alreadyJoined = members.some(m => m.userId === uid);

      return {
        code: 0,
        msg: 'success',
        data: {
          familyId: family._id,
          familyName: family.familyName,
          description: family.description || '',
          memberCount: members.length,
          alreadyJoined,
          // 仅返回姓名/辈分/称谓/是否已认领，不泄露手机号与住址隐私
          members: members.map(m => ({
            _id: m._id,
            name: m.name,
            generation: m.generation,
            relation: m.relation || '',
            gender: m.gender || 0,
            claimed: !!m.userId
          }))
        }
      };
    } catch (e) {
      throw ({ code: e.code || ERROR_CODES.DB_ERROR.code, message: e.message || ERROR_CODES.DB_ERROR.message });
    }
  },

  // 获取家族详情（含邀请码与当前用户角色）
  async getFamilyDetail(familyId) {
    const uid = await checkLogin(this);
    if (!familyId || typeof familyId !== 'string') {
      throw ({ code: ERROR_CODES.PARAM_ERROR.code, message: 'familyId 必填' });
    }

    const memberInfo = await checkFamilyMembership(uid, familyId);

    try {
      const res = await db.collection('family').doc(familyId).get();
      if (!res.data || !res.data.length || res.data[0].isDeleted) {
        throw ({ code: ERROR_CODES.FAMILY_NOT_FOUND.code, message: ERROR_CODES.FAMILY_NOT_FOUND.message });
      }

      const family = res.data[0];
      let inviteCode = family.inviteCode;
      if (!inviteCode) {
        inviteCode = await generateUniqueInviteCode();
        await db.collection('family').doc(familyId).update({ inviteCode, updateTime: Date.now() });
      }

      return {
        code: 0,
        msg: 'success',
        data: {
          _id: family._id,
          id: family._id,
          familyName: family.familyName,
          description: family.description || '',
          coverImage: family.coverImage || '',
          inviteCode,
          ownerId: family.ownerId,
          memberCount: family.memberCount || 1,
          myRole: memberInfo.role || ROLES.MEMBER
        }
      };
    } catch (e) {
      throw ({ code: e.code || ERROR_CODES.DB_ERROR.code, message: e.message || ERROR_CODES.DB_ERROR.message });
    }
  },

  // 更新家族信息（管理员以上）
  async updateFamily(familyId, data) {
    const uid = await checkLogin(this);
    if (!familyId || !data || typeof data !== 'object') {
      throw ({ code: ERROR_CODES.PARAM_ERROR.code, message: '参数不完整' });
    }

    const memberInfo = await checkFamilyMembership(uid, familyId);
    checkFamilyRole(memberInfo, ROLES.ADMIN);

    const updates = {};
    if (data.familyName !== undefined) {
      const name = String(data.familyName).trim();
      if (name.length < 2 || name.length > 20) {
        throw ({ code: ERROR_CODES.PARAM_ERROR.code, message: '家族名称长度为2-20字符' });
      }
      updates.familyName = name;
    }
    if (data.description !== undefined) {
      updates.description = String(data.description).trim().slice(0, 200);
    }

    if (Object.keys(updates).length === 0) {
      throw ({ code: ERROR_CODES.PARAM_ERROR.code, message: '无有效更新字段' });
    }

    await db.collection('family').doc(familyId).update({
      ...updates,
      updateTime: Date.now()
    });

    return { code: 0, msg: 'success', data: updates };
  },

  // 刷新家族邀请码（管理员以上）
  async regenerateInviteCode(familyId) {
    const uid = await checkLogin(this);
    if (!familyId) {
      throw ({ code: ERROR_CODES.PARAM_ERROR.code, message: 'familyId 必填' });
    }

    const memberInfo = await checkFamilyMembership(uid, familyId);
    checkFamilyRole(memberInfo, ROLES.ADMIN);

    const inviteCode = await generateUniqueInviteCode();
    await db.collection('family').doc(familyId).update({
      inviteCode,
      updateTime: Date.now()
    });

    return { code: 0, msg: 'success', data: { inviteCode } };
  },

  /**
   * 通过邀请码加入家族（兼容旧字符串入参 & 新智能入谱对象入参）
   * 新入参支持：
   *  - claimMemberId: 认领家族树中已录入但尚未绑定账号的卡片
   *  - relativeToMemberId + relation: 作为新成员，按“我是谁的什么亲戚”自动计算辈分并重排全族树！
   */
  async joinFamilyByCode(payload) {
    const uid = await checkLogin(this);

    const opts = typeof payload === 'string'
      ? { inviteCode: payload }
      : (payload || {});

    const {
      inviteCode,
      claimMemberId,
      relativeToMemberId,
      relation,
      name,
      gender,
      phone
    } = opts;

    if (!inviteCode || typeof inviteCode !== 'string' || !inviteCode.trim()) {
      throw ({ code: ERROR_CODES.PARAM_ERROR.code, message: '请输入邀请码' });
    }

    const cleanCode = inviteCode.trim().toUpperCase();

    try {
      const familyRes = await db.collection('family')
        .where({ inviteCode: cleanCode, isDeleted: false })
        .limit(1)
        .get();

      if (!familyRes.data || familyRes.data.length === 0) {
        throw ({ code: ERROR_CODES.FAMILY_NOT_FOUND.code, message: '邀请码无效或家族不存在' });
      }

      const family = familyRes.data[0];
      const familyId = family._id;

      // 检查是否已在家族中
      const existRes = await db.collection('familyMember')
        .where({ familyId, userId: uid, isDeleted: false })
        .limit(1)
        .get();

      if (existRes.data && existRes.data.length > 0) {
        return {
          code: 0,
          msg: '您已是该家族成员',
          data: { familyId, familyName: family.familyName, alreadyJoined: true }
        };
      }

      const userRes = await db.collection('uni-id-users').doc(uid).get();
      const user = (userRes.data && userRes.data[0]) || {};
      const now = Date.now();

      let joinedMemberId = '';

      if (claimMemberId) {
        // 认领家族树中已存在的未绑定卡片
        const targetRes = await db.collection('familyMember').doc(claimMemberId).get();
        const target = targetRes.data && targetRes.data[0];
        if (!target || target.isDeleted || target.familyId !== familyId) {
          throw ({ code: ERROR_CODES.MEMBER_NOT_FOUND.code, message: '要认领的成员不存在' });
        }
        if (target.userId) {
          throw ({ code: ERROR_CODES.ALREADY_IN_FAMILY.code, message: '该成员卡片已被其他家人认领' });
        }

        await db.collection('familyMember').doc(claimMemberId).update({
          userId: uid,
          avatar: target.avatar || user.avatar || '',
          updateTime: now
        });
        joinedMemberId = claimMemberId;
      } else {
        // 作为新成员加入，根据参照人与亲属关系自动计算辈分并自动重排
        const cleanRelation = (relation && String(relation).trim()) || '家族成员';
        const placement = await resolveKinshipPlacement(familyId, {
          relativeToMemberId,
          relation: cleanRelation,
          fallbackGeneration: 1
        });

        const relationLabel = placement.relativeName && cleanRelation !== '家族成员'
          ? `${placement.relativeName}的${cleanRelation}`
          : cleanRelation;

        const addRes = await db.collection('familyMember').add({
          familyId,
          userId: uid,
          name: (name && String(name).trim()) || user.nickname || '新成员',
          generation: placement.targetGeneration,
          parentId: placement.parentId,
          relativeToId: relativeToMemberId || '',
          avatar: user.avatar || '',
          gender: typeof gender === 'number' ? gender : (user.gender || 0),
          birthday: '',
          relation: relationLabel,
          remark: '',
          role: ROLES.MEMBER,
          createTime: now,
          updateTime: now,
          isDeleted: false
        });
        joinedMemberId = addRes.id;

        if (placement.reverseAttachChildId) {
          await db.collection('familyMember').doc(placement.reverseAttachChildId).update({
            parentId: joinedMemberId,
            updateTime: now
          });
        }

        // 如果填写了手机号或账号已有手机号，自动写入联系方式
        const memberPhone = (phone && String(phone).trim()) || user.phone || '';
        if (memberPhone) {
          await db.collection('memberContact').add({
            memberId: joinedMemberId,
            phone: memberPhone,
            wechat: '',
            email: '',
            homeAddress: '',
            graveAddress: '',
            createTime: now,
            updateTime: now,
            isDeleted: false
          });
        }

        await db.collection('family').doc(familyId).update({
          memberCount: dbCmd.inc(1),
          updateTime: now
        });

        // 关键：自动归一化重排全族辈分！
        await rebalanceFamilyGenerations(familyId);
      }

      await db.collection('uni-id-users').doc(uid).update({
        familyIds: dbCmd.addToSet(familyId),
        updateTime: now
      });

      // 自动加入家族默认群聊
      const groupRes = await db.collection('chatConversation')
        .where({ familyId, type: 'group', isDeleted: false })
        .limit(1)
        .get();
      if (groupRes.data && groupRes.data.length > 0) {
        const group = groupRes.data[0];
        const alreadyInGroup = (group.members || []).some(m => m.userId === uid);
        if (!alreadyInGroup) {
          await db.collection('chatConversation').doc(group._id).update({
            members: dbCmd.push({ userId: uid, joinTime: now }),
            updateTime: now
          });
        }
      }

      return {
        code: 0,
        msg: '加入家族成功',
        data: { familyId, familyName: family.familyName, memberId: joinedMemberId, alreadyJoined: false }
      };
    } catch (e) {
      throw ({ code: e.code || ERROR_CODES.DB_ERROR.code, message: e.message || ERROR_CODES.DB_ERROR.message });
    }
  },

  // 获取完整家族树（不限代数，按辈分自动排序，防孤儿节点丢失）
  async getFamilyTree(familyId) {
    const uid = await checkLogin(this);

    if (!familyId || typeof familyId !== 'string') {
      throw ({ code: ERROR_CODES.PARAM_ERROR.code, message: 'familyId 必填' });
    }

    await checkFamilyMembership(uid, familyId);

    try {
      const [familyRes, membersRes] = await Promise.all([
        db.collection('family').doc(familyId).field({ familyName: true, inviteCode: true }).get(),
        db.collection('familyMember')
          .where({ familyId, isDeleted: false })
          .orderBy('generation', 'asc')
          .orderBy('createTime', 'asc')
          .limit(500)
          .get()
      ]);

      const members = membersRes.data || [];
      const memberIdSet = new Set(members.map(m => m._id));
      const visited = new Set();

      function mapNode(member) {
        return {
          _id: member._id,
          id: member._id,
          userId: member.userId || '',
          name: member.name,
          generation: member.generation || 1,
          parentId: member.parentId || '',
          avatar: member.avatar || '',
          gender: member.gender || 0,
          birthday: member.birthday || '',
          deathDate: member.deathDate || '',
          relation: member.relation || '',
          remark: member.remark || '',
          role: member.role || ROLES.MEMBER
        };
      }

      function buildChildren(parentId, depth) {
        if (depth > 20) return [];
        const children = members.filter(m => m.parentId === parentId && !visited.has(m._id));
        return children.map(child => {
          visited.add(child._id);
          return {
            ...mapNode(child),
            children: buildChildren(child._id, depth + 1)
          };
        });
      }

      const roots = members.filter(m => !m.parentId || !memberIdSet.has(m.parentId));
      const tree = [];
      for (const root of roots) {
        if (visited.has(root._id)) continue;
        visited.add(root._id);
        tree.push({
          ...mapNode(root),
          children: buildChildren(root._id, 2)
        });
      }

      for (const m of members) {
        if (!visited.has(m._id)) {
          visited.add(m._id);
          tree.push({ ...mapNode(m), children: [] });
        }
      }

      const family = (familyRes.data && familyRes.data[0]) || {};

      return {
        code: 0,
        msg: 'success',
        data: {
          tree,
          total: members.length,
          familyName: family.familyName || '我的家族',
          inviteCode: family.inviteCode || ''
        }
      };
    } catch (e) {
      throw ({ code: e.code || ERROR_CODES.DB_ERROR.code, message: e.message || ERROR_CODES.DB_ERROR.message });
    }
  },

  // 获取成员详情含联系方式
  async getMemberDetail(memberId) {
    const uid = await checkLogin(this);

    if (!memberId || typeof memberId !== 'string') {
      throw ({ code: ERROR_CODES.PARAM_ERROR.code, message: 'memberId 必填' });
    }

    try {
      const memberRes = await db.collection('familyMember').doc(memberId).get();
      if (!memberRes.data || memberRes.data.length === 0 || memberRes.data[0].isDeleted) {
        throw ({ code: ERROR_CODES.MEMBER_NOT_FOUND.code, message: ERROR_CODES.MEMBER_NOT_FOUND.message });
      }

      const member = memberRes.data[0];
      const { familyId } = member;

      await checkFamilyMembership(uid, familyId);

      const contactRes = await db.collection('memberContact')
        .where({ memberId, isDeleted: dbCmd.neq(true) })
        .limit(1)
        .get();

      const contact = (contactRes.data && contactRes.data[0]) || {};

      return {
        code: 0,
        msg: 'success',
        data: {
          _id: member._id,
          id: member._id,
          familyId: member.familyId,
          userId: member.userId || '',
          parentId: member.parentId || '',
          name: member.name,
          generation: member.generation || 1,
          avatar: member.avatar || '',
          gender: member.gender || 0,
          birthday: member.birthday || '',
          deathDate: member.deathDate || '',
          relation: member.relation || '',
          remark: member.remark || '',
          role: member.role || ROLES.MEMBER,
          phone: contact.phone || '',
          wechat: contact.wechat || '',
          email: contact.email || '',
          homeAddress: typeof contact.homeAddress === 'string' ? contact.homeAddress : (contact.homeAddress?.detail || ''),
          graveAddress: typeof contact.graveAddress === 'string' ? contact.graveAddress : (contact.graveAddress?.detail || ''),
          graveLocation: contact.graveLocation || null
        }
      };
    } catch (e) {
      throw ({ code: e.code || ERROR_CODES.DB_ERROR.code, message: e.message || ERROR_CODES.DB_ERROR.message });
    }
  },

  /**
   * 添加家族成员（所有已加入的家族成员均可协作补充！支持按「参照人 + 关系」自动算辈分并全族重排）
   */
  async addMember(data) {
    const uid = await checkLogin(this);

    if (!data || typeof data !== 'object') {
      throw ({ code: ERROR_CODES.PARAM_ERROR.code, message: 'data 参数必填' });
    }

    const {
      familyId,
      name,
      generation,
      parentId,
      relativeToMemberId,
      avatar,
      gender,
      birthday,
      deathDate,
      relation,
      remark,
      contact,
      allowDuplicate
    } = data;

    if (!familyId || typeof familyId !== 'string') {
      throw ({ code: ERROR_CODES.PARAM_ERROR.code, message: 'familyId 必填' });
    }
    if (!name || typeof name !== 'string' || !name.trim()) {
      throw ({ code: ERROR_CODES.PARAM_ERROR.code, message: '姓名必填' });
    }

    // 所有本家族成员都可协作补充家族树成员
    await checkFamilyMembership(uid, familyId);

    try {
      const cleanName = name.trim();

      // 服务端同名防重拦截（防止同一个人从不同亲属视角被重复创建）
      if (!allowDuplicate) {
        const dupRes = await db.collection('familyMember')
          .where({ familyId, name: cleanName, isDeleted: false })
          .field({ _id: true, name: true, generation: true, relation: true, gender: true })
          .limit(5)
          .get();
        if (dupRes.data && dupRes.data.length > 0) {
          return {
            code: 409,
            msg: `家族中已存在名为「${cleanName}」的成员，请直接关联为同一人；如确为同族重名不同人，请确认后再添加`,
            data: { duplicates: dupRes.data }
          };
        }
      }

      const cleanRelation = relation ? String(relation).trim() : '';
      const placement = await resolveKinshipPlacement(familyId, {
        relativeToMemberId,
        relation: cleanRelation,
        fallbackGeneration: typeof generation === 'number' ? generation : 1,
        explicitParentId: parentId || ''
      });

      const relationDisplay = placement.relativeName && cleanRelation
        ? `${placement.relativeName}的${cleanRelation}`
        : cleanRelation;

      const now = Date.now();
      const addRes = await db.collection('familyMember').add({
        familyId,
        userId: '',
        name: name.trim(),
        generation: placement.targetGeneration,
        parentId: placement.parentId,
        relativeToId: relativeToMemberId || '',
        avatar: avatar || '',
        gender: gender || 0,
        birthday: birthday || '',
        deathDate: deathDate || '',
        relation: relationDisplay,
        remark: remark ? String(remark).trim().slice(0, 200) : '',
        role: ROLES.MEMBER,
        createTime: now,
        updateTime: now,
        isDeleted: false
      });

      const memberId = addRes.id;

      // 如果新添的是参照人的父亲/母亲，反向把参照人的 parentId 挂到新成员下
      if (placement.reverseAttachChildId) {
        await db.collection('familyMember').doc(placement.reverseAttachChildId).update({
          parentId: memberId,
          updateTime: now
        });
      }

      if (contact && typeof contact === 'object') {
        const contactDoc = {
          memberId,
          phone: contact.phone || '',
          wechat: contact.wechat || '',
          email: contact.email || '',
          homeAddress: contact.homeAddress || '',
          graveAddress: contact.graveAddress || '',
          createTime: now,
          updateTime: now,
          isDeleted: false
        };
        if (contact.graveLocation && typeof contact.graveLocation === 'object') {
          contactDoc.graveLocation = contact.graveLocation;
        }
        await db.collection('memberContact').add(contactDoc);
      }

      await db.collection('family').doc(familyId).update({
        memberCount: dbCmd.inc(1),
        updateTime: now
      });

      // 自动全族辈分归一化重排！
      const shifted = await rebalanceFamilyGenerations(familyId);

      return { code: 0, msg: 'success', data: { memberId, rebalancedShift: shifted } };
    } catch (e) {
      throw ({ code: e.code || ERROR_CODES.DB_ERROR.code, message: e.message || ERROR_CODES.DB_ERROR.message });
    }
  },

  // 更新成员信息（同族成员可补充资料，编辑辈分后自动重排，修改角色仍仅限族主）
  async updateMember(memberId, data) {
    const uid = await checkLogin(this);

    if (!memberId || typeof memberId !== 'string') {
      throw ({ code: ERROR_CODES.PARAM_ERROR.code, message: 'memberId 必填' });
    }
    if (!data || typeof data !== 'object') {
      throw ({ code: ERROR_CODES.PARAM_ERROR.code, message: 'data 参数必填' });
    }

    try {
      const memberRes = await db.collection('familyMember').doc(memberId).get();
      if (!memberRes.data || memberRes.data.length === 0 || memberRes.data[0].isDeleted) {
        throw ({ code: ERROR_CODES.MEMBER_NOT_FOUND.code, message: ERROR_CODES.MEMBER_NOT_FOUND.message });
      }

      const member = memberRes.data[0];
      const { familyId } = member;

      const memberInfo = await checkFamilyMembership(uid, familyId);

      // 如果传入了参照人 + 关系，则自动重算目标辈分
      let computedGeneration = data.generation;
      let computedParentId = data.parentId;
      let computedRelation = data.relation;
      let reverseAttachChildId = '';

      if (data.relativeToMemberId && data.relativeToMemberId !== memberId && data.relation) {
        const placement = await resolveKinshipPlacement(familyId, {
          relativeToMemberId: data.relativeToMemberId,
          relation: String(data.relation).trim(),
          fallbackGeneration: typeof data.generation === 'number' ? data.generation : member.generation,
          explicitParentId: data.parentId || ''
        });
        computedGeneration = placement.targetGeneration;
        if (placement.parentId) computedParentId = placement.parentId;
        if (placement.relativeName) {
          computedRelation = `${placement.relativeName}的${String(data.relation).trim()}`;
        }
        reverseAttachChildId = placement.reverseAttachChildId;
      }

      const allowedFields = ['name', 'generation', 'parentId', 'avatar', 'gender', 'birthday', 'deathDate', 'relation', 'remark', 'role'];
      const merged = {
        ...data,
        ...(computedGeneration !== undefined && { generation: computedGeneration }),
        ...(computedParentId !== undefined && { parentId: computedParentId }),
        ...(computedRelation !== undefined && { relation: computedRelation })
      };

      const updates = {};
      for (const field of allowedFields) {
        if (merged[field] !== undefined) {
          if (field === 'parentId' && merged[field] === memberId) {
            throw ({ code: ERROR_CODES.PARAM_ERROR.code, message: '不能将自己设为上级成员' });
          }
          if (field === 'role') {
            if (memberInfo.role !== ROLES.OWNER) {
              throw ({ code: ERROR_CODES.PERMISSION_DENIED.code, message: '只有族主可修改角色' });
            }
            if (![ROLES.OWNER, ROLES.ADMIN, ROLES.MEMBER].includes(merged[field])) {
              throw ({ code: ERROR_CODES.PARAM_ERROR.code, message: 'role 值不合法' });
            }
          }
          updates[field] = merged[field];
        }
      }

      const { phone, wechat, homeAddress, graveAddress, graveLocation } = data;
      const contactFields = { phone, wechat, homeAddress, graveAddress, graveLocation };
      const hasContactUpdate = Object.values(contactFields).some(v => v !== undefined);

      if (Object.keys(updates).length === 0 && !hasContactUpdate) {
        throw ({ code: ERROR_CODES.PARAM_ERROR.code, message: '至少更新一个字段' });
      }

      const now = Date.now();
      if (Object.keys(updates).length > 0) {
        await db.collection('familyMember').doc(memberId).update({
          ...updates,
          updateTime: now
        });
      }

      if (reverseAttachChildId && reverseAttachChildId !== memberId) {
        await db.collection('familyMember').doc(reverseAttachChildId).update({
          parentId: memberId,
          updateTime: now
        });
      }

      if (hasContactUpdate) {
        const contactRes = await db.collection('memberContact')
          .where({ memberId, isDeleted: dbCmd.neq(true) })
          .limit(1)
          .get();

        if (contactRes.data && contactRes.data.length > 0) {
          const contactUpdate = {
            ...(phone !== undefined && { phone }),
            ...(wechat !== undefined && { wechat }),
            ...(homeAddress !== undefined && { homeAddress }),
            ...(graveAddress !== undefined && { graveAddress }),
            updateTime: now
          };
          if (graveLocation && typeof graveLocation === 'object') {
            contactUpdate.graveLocation = graveLocation;
          }
          await db.collection('memberContact').doc(contactRes.data[0]._id).update(contactUpdate);
        } else {
          const contactDoc = {
            memberId,
            phone: phone || '',
            wechat: wechat || '',
            homeAddress: homeAddress || '',
            graveAddress: graveAddress || '',
            createTime: now,
            updateTime: now,
            isDeleted: false
          };
          if (graveLocation && typeof graveLocation === 'object') {
            contactDoc.graveLocation = graveLocation;
          }
          await db.collection('memberContact').add(contactDoc);
        }
      }

      // 如果调整了辈分，自动归一化重排全族树
      if (updates.generation !== undefined) {
        await rebalanceFamilyGenerations(familyId);
      }

      return { code: 0, msg: 'success' };
    } catch (e) {
      throw ({ code: e.code || ERROR_CODES.DB_ERROR.code, message: e.message || ERROR_CODES.DB_ERROR.message });
    }
  },

  // 删除家族成员（软删除，管理员以上可操作，不可删除族主；删除后自动重排辈分）
  async deleteMember(memberId) {
    const uid = await checkLogin(this);

    if (!memberId || typeof memberId !== 'string') {
      throw ({ code: ERROR_CODES.PARAM_ERROR.code, message: 'memberId 必填' });
    }

    try {
      const memberRes = await db.collection('familyMember').doc(memberId).get();
      if (!memberRes.data || memberRes.data.length === 0 || memberRes.data[0].isDeleted) {
        throw ({ code: ERROR_CODES.MEMBER_NOT_FOUND.code, message: ERROR_CODES.MEMBER_NOT_FOUND.message });
      }

      const member = memberRes.data[0];
      const { familyId } = member;

      const operator = await checkFamilyMembership(uid, familyId);
      checkFamilyRole(operator, ROLES.ADMIN);

      if (member.role === ROLES.OWNER) {
        throw ({ code: ERROR_CODES.PERMISSION_DENIED.code, message: '不能删除族主成员' });
      }

      const now = Date.now();
      await db.collection('familyMember').doc(memberId).update({
        isDeleted: true,
        updateTime: now
      });

      await db.collection('memberContact')
        .where({ memberId })
        .update({ isDeleted: true, updateTime: now });

      await db.collection('familyMember')
        .where({ familyId, parentId: memberId, isDeleted: false })
        .update({ parentId: '', updateTime: now });

      await db.collection('family').doc(familyId).update({
        memberCount: dbCmd.inc(-1),
        updateTime: now
      });

      await rebalanceFamilyGenerations(familyId);

      return { code: 0, msg: 'success', data: { memberId } };
    } catch (e) {
      throw ({ code: e.code || ERROR_CODES.DB_ERROR.code, message: e.message || ERROR_CODES.DB_ERROR.message });
    }
  },

  // 按姓名搜索成员
  async searchMembers(familyId, keyword) {
    const uid = await checkLogin(this);

    if (!familyId || typeof familyId !== 'string') {
      throw ({ code: ERROR_CODES.PARAM_ERROR.code, message: 'familyId 必填' });
    }
    if (!keyword || typeof keyword !== 'string') {
      throw ({ code: ERROR_CODES.PARAM_ERROR.code, message: 'keyword 必填' });
    }

    await checkFamilyMembership(uid, familyId);

    try {
      const safeKeyword = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const membersRes = await db.collection('familyMember')
        .where({
          familyId,
          isDeleted: false,
          name: new RegExp(safeKeyword, 'i')
        })
        .orderBy('createTime', 'desc')
        .limit(PAGE_SIZE)
        .get();

      return {
        code: 0,
        msg: 'success',
        data: {
          list: membersRes.data.map(m => ({
            _id: m._id,
            id: m._id,
            name: m.name,
            generation: m.generation || 1,
            avatar: m.avatar || '',
            gender: m.gender || 0,
            relation: m.relation || ''
          })),
          total: membersRes.data.length
        }
      };
    } catch (e) {
      throw ({ code: e.code || ERROR_CODES.DB_ERROR.code, message: e.message || ERROR_CODES.DB_ERROR.message });
    }
  },

  // 按辈分分组获取成员列表
  async getContactsByGeneration(familyId) {
    const uid = await checkLogin(this);

    if (!familyId || typeof familyId !== 'string') {
      throw ({ code: ERROR_CODES.PARAM_ERROR.code, message: 'familyId 必填' });
    }

    await checkFamilyMembership(uid, familyId);

    try {
      const membersRes = await db.collection('familyMember')
        .where({ familyId, isDeleted: false })
        .orderBy('generation', 'asc')
        .orderBy('createTime', 'asc')
        .limit(500)
        .get();

      const grouped = {};
      for (const m of membersRes.data) {
        const gen = m.generation || 1;
        if (!grouped[gen]) grouped[gen] = [];
        grouped[gen].push({
          _id: m._id,
          id: m._id,
          name: m.name,
          avatar: m.avatar || '',
          gender: m.gender || 0,
          relation: m.relation || ''
        });
      }

      return { code: 0, msg: 'success', data: grouped };
    } catch (e) {
      throw ({ code: e.code || ERROR_CODES.DB_ERROR.code, message: e.message || ERROR_CODES.DB_ERROR.message });
    }
  },

  // 获取通讯录（含联系方式与绑定 userId）
  async getContactList(familyId) {
    const uid = await checkLogin(this);

    if (!familyId || typeof familyId !== 'string') {
      throw ({ code: ERROR_CODES.PARAM_ERROR.code, message: 'familyId 必填' });
    }

    await checkFamilyMembership(uid, familyId);

    try {
      const membersRes = await db.collection('familyMember')
        .where({ familyId, isDeleted: false })
        .orderBy('generation', 'asc')
        .orderBy('createTime', 'asc')
        .limit(500)
        .get();

      const memberIds = membersRes.data.map(m => m._id);
      const contactsRes = memberIds.length > 0
        ? await db.collection('memberContact')
            .where({ memberId: dbCmd.in(memberIds), isDeleted: dbCmd.neq(true) })
            .limit(500)
            .get()
        : { data: [] };

      const contactMap = {};
      for (const c of contactsRes.data) {
        contactMap[c.memberId] = c;
      }

      const list = membersRes.data.map(m => {
        const contact = contactMap[m._id] || {};
        return {
          _id: m._id,
          id: m._id,
          userId: m.userId || '',
          name: m.name,
          generation: m.generation || 1,
          avatar: m.avatar || '',
          gender: m.gender || 0,
          relation: m.relation || '',
          role: m.role || ROLES.MEMBER,
          remark: m.remark || '',
          phone: contact.phone || '',
          wechat: contact.wechat || '',
          homeAddress: typeof contact.homeAddress === 'string' ? contact.homeAddress : (contact.homeAddress?.detail || ''),
          graveAddress: typeof contact.graveAddress === 'string' ? contact.graveAddress : (contact.graveAddress?.detail || ''),
          graveLocation: contact.graveLocation || null
        };
      });

      return { code: 0, msg: 'success', data: { list } };
    } catch (e) {
      throw ({ code: e.code || ERROR_CODES.DB_ERROR.code, message: e.message || ERROR_CODES.DB_ERROR.message });
    }
  },

  // 获取我加入的所有家族
  async getMyFamilies() {
    const uid = await checkLogin(this);

    try {
      const userRes = await db.collection('uni-id-users').doc(uid).get();
      const user = (userRes.data && userRes.data[0]) || {};
      const familyIds = Array.isArray(user.familyIds) ? user.familyIds : [];

      if (familyIds.length === 0) {
        return { code: 0, msg: 'success', data: [] };
      }

      const familiesRes = await db.collection('family')
        .where({
          _id: dbCmd.in(familyIds),
          isDeleted: false
        })
        .orderBy('createTime', 'desc')
        .get();

      const list = await Promise.all(familiesRes.data.map(async family => {
        const memberRes = await db.collection('familyMember')
          .where({ familyId: family._id, userId: uid, isDeleted: false })
          .limit(1)
          .get();
        const role = memberRes.data[0] ? memberRes.data[0].role : ROLES.MEMBER;

        return {
          _id: family._id,
          id: family._id,
          familyName: family.familyName,
          description: family.description || '',
          coverImage: family.coverImage || '',
          inviteCode: family.inviteCode || '',
          memberCount: family.memberCount || 1,
          role,
          isOwner: role === ROLES.OWNER
        };
      }));

      return { code: 0, msg: 'success', data: list };
    } catch (e) {
      throw ({ code: e.code || ERROR_CODES.DB_ERROR.code, message: e.message || ERROR_CODES.DB_ERROR.message });
    }
  },

  // 移交族主身份（仅现任族主可操作，目标成员须已绑定账号）
  async transferOwnership(familyId, targetMemberId) {
    const uid = await checkLogin(this);
    if (!familyId || !targetMemberId) {
      throw ({ code: ERROR_CODES.PARAM_ERROR.code, message: '参数不完整' });
    }

    const myMember = await checkFamilyMembership(uid, familyId);
    checkFamilyRole(myMember, ROLES.OWNER);

    if (myMember._id === targetMemberId) {
      throw ({ code: ERROR_CODES.PARAM_ERROR.code, message: '您已是当前族主' });
    }

    const targetRes = await db.collection('familyMember').doc(targetMemberId).get();
    if (!targetRes.data || !targetRes.data.length || targetRes.data[0].isDeleted || targetRes.data[0].familyId !== familyId) {
      throw ({ code: ERROR_CODES.MEMBER_NOT_FOUND.code, message: ERROR_CODES.MEMBER_NOT_FOUND.message });
    }

    const target = targetRes.data[0];
    if (!target.userId) {
      throw ({ code: ERROR_CODES.PARAM_ERROR.code, message: '目标成员尚未认领账号，暂不可移交族主' });
    }

    const now = Date.now();
    await db.collection('familyMember').doc(myMember._id).update({ role: ROLES.ADMIN, updateTime: now });
    await db.collection('familyMember').doc(target._id).update({ role: ROLES.OWNER, updateTime: now });
    await db.collection('family').doc(familyId).update({ ownerId: target.userId, updateTime: now });

    return {
      code: 0,
      msg: '族主移交成功',
      data: { newOwnerMemberId: target._id, newOwnerUserId: target.userId }
    };
  },

  /**
   * 将「已有成员」直接关联为某参照亲属的新关系（不重复新建成员卡片！）
   * 例如：已添加过“我的外婆”，再添加“妈妈的母亲”时直接关联同一人，自动补齐父子血缘连线
   */
  async linkExistingMember(data) {
    const uid = await checkLogin(this);
    const { familyId, existingMemberId, relativeToMemberId, relation } = data || {};
    if (!familyId || !existingMemberId || !relativeToMemberId || !relation) {
      throw ({ code: ERROR_CODES.PARAM_ERROR.code, message: '参数不完整' });
    }
    if (existingMemberId === relativeToMemberId) {
      throw ({ code: ERROR_CODES.PARAM_ERROR.code, message: '不能将成员关联到自己' });
    }

    await checkFamilyMembership(uid, familyId);

    const [existRes, refRes] = await Promise.all([
      db.collection('familyMember').doc(existingMemberId).get(),
      db.collection('familyMember').doc(relativeToMemberId).get()
    ]);

    const existing = existRes.data && existRes.data[0];
    const refMember = refRes.data && refRes.data[0];
    if (!existing || existing.isDeleted || existing.familyId !== familyId) {
      throw ({ code: ERROR_CODES.MEMBER_NOT_FOUND.code, message: '目标成员不存在' });
    }
    if (!refMember || refMember.isDeleted || refMember.familyId !== familyId) {
      throw ({ code: ERROR_CODES.MEMBER_NOT_FOUND.code, message: '参照亲属不存在' });
    }

    const cleanRel = String(relation).trim();
    const now = Date.now();
    const existUpdates = { updateTime: now };

    // 按直系关系自动补全父子血缘边（防环：不能把祖先挂到后代名下）
    if (DIRECT_PARENT_RELATIONS.has(cleanRel)) {
      if (!refMember.parentId && existing.parentId !== refMember._id) {
        await db.collection('familyMember').doc(refMember._id).update({
          parentId: existing._id,
          updateTime: now
        });
      }
    } else if (DIRECT_CHILD_RELATIONS.has(cleanRel)) {
      if (!existing.parentId && refMember.parentId !== existing._id) {
        existUpdates.parentId = refMember._id;
      }
    } else if (DIRECT_SIBLING_RELATIONS.has(cleanRel)) {
      if (!existing.parentId && refMember.parentId) {
        existUpdates.parentId = refMember.parentId;
      } else if (existing.parentId && !refMember.parentId) {
        await db.collection('familyMember').doc(refMember._id).update({
          parentId: existing.parentId,
          updateTime: now
        });
      }
    }

    // 同步补充关系说明（避免覆盖原有有效称谓）
    const newRelLabel = `${refMember.name}的${cleanRel}`;
    if (!existing.relation) {
      existUpdates.relation = newRelLabel;
    } else if (!existing.relation.includes(newRelLabel) && existing.relation.length < 36) {
      existUpdates.relation = `${existing.relation} / ${newRelLabel}`.slice(0, 50);
    }

    await db.collection('familyMember').doc(existing._id).update(existUpdates);
    const shifted = await rebalanceFamilyGenerations(familyId);

    return {
      code: 0,
      msg: '已关联为同一位家族成员',
      data: { memberId: existing._id, rebalancedShift: shifted }
    };
  },

  /**
   * 无损合并两位重复录入的家族成员（管理员以上可操作，保留 keepMemberId，归并 removeMemberId 的资料与子女后软删除）
   */
  async mergeDuplicateMembers(data) {
    const uid = await checkLogin(this);
    const { familyId, keepMemberId, removeMemberId } = data || {};
    if (!familyId || !keepMemberId || !removeMemberId) {
      throw ({ code: ERROR_CODES.PARAM_ERROR.code, message: '参数不完整' });
    }
    if (keepMemberId === removeMemberId) {
      throw ({ code: ERROR_CODES.PARAM_ERROR.code, message: '请选择两位不同的成员进行合并' });
    }

    const myMember = await checkFamilyMembership(uid, familyId);
    checkFamilyRole(myMember, ROLES.ADMIN);

    const [keepRes, remRes] = await Promise.all([
      db.collection('familyMember').doc(keepMemberId).get(),
      db.collection('familyMember').doc(removeMemberId).get()
    ]);

    const keep = keepRes.data && keepRes.data[0];
    const rem = remRes.data && remRes.data[0];
    if (!keep || keep.isDeleted || keep.familyId !== familyId) {
      throw ({ code: ERROR_CODES.MEMBER_NOT_FOUND.code, message: '保留成员不存在' });
    }
    if (!rem || rem.isDeleted || rem.familyId !== familyId) {
      throw ({ code: ERROR_CODES.MEMBER_NOT_FOUND.code, message: '待合并成员不存在' });
    }
    if (rem.role === ROLES.OWNER) {
      throw ({ code: ERROR_CODES.PERMISSION_DENIED.code, message: '不可移除族主卡片，请将族主设为保留项' });
    }

    const now = Date.now();
    // 1. 无损合并基础字段（保留项缺失的字段自动从被合并项补全）
    const keepUpdates = { updateTime: now };
    if (!keep.userId && rem.userId) keepUpdates.userId = rem.userId;
    if (!keep.avatar && rem.avatar) keepUpdates.avatar = rem.avatar;
    if (!keep.gender && rem.gender) keepUpdates.gender = rem.gender;
    if (!keep.birthday && rem.birthday) keepUpdates.birthday = rem.birthday;
    if (!keep.deathDate && rem.deathDate) keepUpdates.deathDate = rem.deathDate;
    if (!keep.parentId && rem.parentId && rem.parentId !== keep._id) keepUpdates.parentId = rem.parentId;
    if (rem.remark && rem.remark !== keep.remark) {
      keepUpdates.remark = keep.remark ? `${keep.remark}；${rem.remark}`.slice(0, 200) : rem.remark;
    }
    if (rem.relation && keep.relation && !keep.relation.includes(rem.relation) && keep.relation.length < 34) {
      keepUpdates.relation = `${keep.relation} / ${rem.relation}`.slice(0, 50);
    } else if (!keep.relation && rem.relation) {
      keepUpdates.relation = rem.relation;
    }
    await db.collection('familyMember').doc(keep._id).update(keepUpdates);

    // 2. 合并联系方式与坟位
    const [keepContactRes, remContactRes] = await Promise.all([
      db.collection('memberContact').where({ memberId: keep._id, isDeleted: dbCmd.neq(true) }).limit(1).get(),
      db.collection('memberContact').where({ memberId: rem._id, isDeleted: dbCmd.neq(true) }).limit(1).get()
    ]);
    const keepContact = keepContactRes.data && keepContactRes.data[0];
    const remContact = remContactRes.data && remContactRes.data[0];
    if (remContact) {
      if (keepContact) {
        const cu = { updateTime: now };
        if (!keepContact.phone && remContact.phone) cu.phone = remContact.phone;
        if (!keepContact.wechat && remContact.wechat) cu.wechat = remContact.wechat;
        if (!keepContact.homeAddress && remContact.homeAddress) cu.homeAddress = remContact.homeAddress;
        if (!keepContact.graveAddress && remContact.graveAddress) cu.graveAddress = remContact.graveAddress;
        if (!keepContact.graveLocation && remContact.graveLocation) cu.graveLocation = remContact.graveLocation;
        await db.collection('memberContact').doc(keepContact._id).update(cu);
      } else {
        await db.collection('memberContact').doc(remContact._id).update({ memberId: keep._id, updateTime: now });
      }
    }

    // 3. 把原本挂在被合并成员下的子女全部迁移到保留成员下
    const childrenRes = await db.collection('familyMember')
      .where({ familyId, parentId: rem._id, isDeleted: false })
      .field({ _id: true })
      .limit(200)
      .get();
    if (childrenRes.data && childrenRes.data.length > 0) {
      await Promise.all(
        childrenRes.data
          .filter(ch => ch._id !== keep._id)
          .map(ch => db.collection('familyMember').doc(ch._id).update({ parentId: keep._id, updateTime: now }))
      );
    }

    // 4. 软删除重复卡片并更新家族人数与辈分
    await db.collection('familyMember').doc(rem._id).update({ isDeleted: true, updateTime: now });
    await db.collection('family').doc(familyId).update({ memberCount: dbCmd.inc(-1), updateTime: now });
    await rebalanceFamilyGenerations(familyId);

    return {
      code: 0,
      msg: '合并成功，已自动归并资料与子女关系',
      data: { keepMemberId: keep._id, removedMemberId: rem._id }
    };
  },

  _beforeError(err) {
    console.error('[co-family] error:', JSON.stringify(err));
    return {
      code: err.code || -1,
      msg: err.message || '系统错误',
      message: err.message || '系统错误'
    };
  }
};
