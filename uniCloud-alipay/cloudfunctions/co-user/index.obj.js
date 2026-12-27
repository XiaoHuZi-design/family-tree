'use strict';

const crypto = require('crypto');
const db = uniCloud.database();
const dbCmd = db.command;
const { checkLogin } = require('./utils/permission.js');
const { ERROR_CODES } = require('./utils/constants.js');
const config = require('./config.js');

function generateToken(uid) {
  const randomPart = crypto.randomBytes(24).toString('hex');
  return `${uid}_${Date.now()}_${randomPart}`;
}

function hashPassword(password, salt) {
  const realSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, realSalt, 32).toString('hex');
  return { salt: realSalt, hash: derived };
}

function verifyPassword(password, salt, expectedHash) {
  if (!salt || !expectedHash) return false;
  const derived = crypto.scryptSync(password, salt, 32);
  const expected = Buffer.from(expectedHash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

async function buildLoginResult(uid, isNewUser) {
  const token = generateToken(uid);
  const tokenExpired = Date.now() + 7 * 24 * 60 * 60 * 1000; // 7天有效

  await db.collection('uni-id-users').doc(uid).update({
    token,
    tokenExpired,
    last_login_date: Date.now(),
    updateTime: Date.now()
  });

  const userInfoRes = await db.collection('uni-id-users').doc(uid).get();
  const userInfo = (userInfoRes.data && userInfoRes.data[0]) || {};
  const familyIds = Array.isArray(userInfo.familyIds) ? userInfo.familyIds : [];

  // 如果已加入家族，查出在第一个家族中的真实角色
  let role = userInfo.role || 'member';
  const primaryFamilyId = familyIds[0] || '';
  if (primaryFamilyId) {
    const memberRes = await db.collection('familyMember')
      .where({ familyId: primaryFamilyId, userId: uid, isDeleted: false })
      .field({ role: true })
      .limit(1)
      .get();
    if (memberRes.data && memberRes.data.length > 0 && memberRes.data[0].role) {
      role = memberRes.data[0].role;
    }
  }

  return {
    token,
    tokenExpired,
    newUser: isNewUser,
    userInfo: {
      _id: uid,
      uid,
      nickname: userInfo.nickname || '家族成员',
      avatar: userInfo.avatar || '',
      phone: userInfo.phone ? userInfo.phone.replace(/(\d{3})\d{4}(\d{4})/, '$1****$2') : '',
      role,
      familyId: primaryFamilyId,
      familyIds
    }
  };
}

module.exports = {
  // 微信小程序登录（通过 code 换取真实 openid）
  async wxLogin(code) {
    if (!code || typeof code !== 'string') {
      throw ({
        code: ERROR_CODES.PARAM_ERROR.code,
        message: 'code 参数必填且为字符串'
      });
    }

    try {
      let wxOpenid = '';
      let wxUnionid = '';

      if (config.WX_MP_APPID && config.WX_MP_SECRET) {
        const wxRes = await uniCloud.httpclient.request(
          'https://api.weixin.qq.com/sns/jscode2session',
          {
            method: 'GET',
            dataType: 'json',
            data: {
              appid: config.WX_MP_APPID,
              secret: config.WX_MP_SECRET,
              js_code: code,
              grant_type: 'authorization_code'
            },
            timeout: 10000
          }
        );

        const body = wxRes.data || {};
        if (body.errcode || !body.openid) {
          throw ({
            code: ERROR_CODES.WX_LOGIN_FAILED.code,
            message: body.errmsg ? `微信登录失败: ${body.errmsg}` : '微信凭证校验失败'
          });
        }
        wxOpenid = body.openid;
        wxUnionid = body.unionid || '';
      } else {
        throw ({
          code: ERROR_CODES.WX_LOGIN_FAILED.code,
          message: '服务端未配置微信小程序 AppSecret，请在 co-user/config.js 或环境变量中配置 WX_MP_SECRET'
        });
      }

      // 优先通过 unionid（跨小程序/App统一账号）或 openid 查找用户
      let uid = '';
      let isNewUser = false;

      if (wxUnionid) {
        const unionRes = await db.collection('uni-id-users')
          .where({ wx_unionid: wxUnionid, isDeleted: dbCmd.neq(true) })
          .limit(1)
          .get();
        if (unionRes.data && unionRes.data.length > 0) {
          uid = unionRes.data[0]._id;
        }
      }

      if (!uid) {
        const openidRes = await db.collection('uni-id-users')
          .where({ wx_openid: wxOpenid, isDeleted: dbCmd.neq(true) })
          .limit(1)
          .get();
        if (openidRes.data && openidRes.data.length > 0) {
          uid = openidRes.data[0]._id;
        }
      }

      if (!uid) {
        const addRes = await db.collection('uni-id-users').add({
          nickname: '微信用户',
          avatar: '',
          wx_openid: wxOpenid,
          wx_unionid: wxUnionid,
          familyIds: [],
          role: 'member',
          isDeleted: false,
          register_date: Date.now(),
          createTime: Date.now(),
          updateTime: Date.now()
        });
        uid = addRes.id;
        isNewUser = true;
      } else if (wxUnionid) {
        await db.collection('uni-id-users').doc(uid).update({
          wx_openid: wxOpenid,
          wx_unionid: wxUnionid,
          updateTime: Date.now()
        });
      }

      return await buildLoginResult(uid, isNewUser);
    } catch (e) {
      if (e.code) throw e;
      throw ({
        code: ERROR_CODES.WX_LOGIN_FAILED.code,
        message: e.message || '微信登录异常'
      });
    }
  },

  // App 端微信 OAuth 登录（需在微信开放平台申请移动应用）
  async appWechatLogin(authData) {
    if (!authData || !authData.openid || !authData.accessToken) {
      throw ({
        code: ERROR_CODES.PARAM_ERROR.code,
        message: '微信授权参数不完整'
      });
    }

    try {
      // 调用微信接口校验 access_token 并获取 unionid / 资料
      const wxRes = await uniCloud.httpclient.request(
        'https://api.weixin.qq.com/sns/userinfo',
        {
          method: 'GET',
          dataType: 'json',
          data: {
            access_token: authData.accessToken,
            openid: authData.openid,
            lang: 'zh_CN'
          },
          timeout: 10000
        }
      );

      const body = wxRes.data || {};
      if (body.errcode || !body.openid) {
        throw ({
          code: ERROR_CODES.WX_LOGIN_FAILED.code,
          message: body.errmsg || 'App 微信授权校验失败'
        });
      }

      const appOpenid = body.openid;
      const wxUnionid = body.unionid || '';

      let uid = '';
      let isNewUser = false;

      if (wxUnionid) {
        const unionRes = await db.collection('uni-id-users')
          .where({ wx_unionid: wxUnionid, isDeleted: dbCmd.neq(true) })
          .limit(1)
          .get();
        if (unionRes.data && unionRes.data.length > 0) {
          uid = unionRes.data[0]._id;
        }
      }

      if (!uid) {
        const appRes = await db.collection('uni-id-users')
          .where({ wx_app_openid: appOpenid, isDeleted: dbCmd.neq(true) })
          .limit(1)
          .get();
        if (appRes.data && appRes.data.length > 0) {
          uid = appRes.data[0]._id;
        }
      }

      if (!uid) {
        const addRes = await db.collection('uni-id-users').add({
          nickname: body.nickname || '微信用户',
          avatar: body.headimgurl || '',
          wx_app_openid: appOpenid,
          wx_unionid: wxUnionid,
          gender: body.sex || 0,
          familyIds: [],
          role: 'member',
          isDeleted: false,
          register_date: Date.now(),
          createTime: Date.now(),
          updateTime: Date.now()
        });
        uid = addRes.id;
        isNewUser = true;
      }

      return await buildLoginResult(uid, isNewUser);
    } catch (e) {
      if (e.code) throw e;
      throw ({
        code: ERROR_CODES.WX_LOGIN_FAILED.code,
        message: e.message || 'App 微信登录异常'
      });
    }
  },

  // iOS App Apple 登录（App Store 审核要求：提供第三方登录时必须提供 Sign in with Apple）
  async appleLogin(authData) {
    if (!authData || !authData.openid) {
      throw ({
        code: ERROR_CODES.PARAM_ERROR.code,
        message: 'Apple 授权参数不完整'
      });
    }

    try {
      const appleOpenid = String(authData.openid);
      const existRes = await db.collection('uni-id-users')
        .where({ apple_openid: appleOpenid, isDeleted: dbCmd.neq(true) })
        .limit(1)
        .get();

      let uid = '';
      let isNewUser = false;

      if (existRes.data && existRes.data.length > 0) {
        uid = existRes.data[0]._id;
      } else {
        const fullName = authData.fullName || '';
        const nickname = fullName.trim() || ('苹果用户' + appleOpenid.slice(-4));
        const addRes = await db.collection('uni-id-users').add({
          nickname,
          avatar: '',
          apple_openid: appleOpenid,
          email: authData.email || '',
          familyIds: [],
          role: 'member',
          isDeleted: false,
          register_date: Date.now(),
          createTime: Date.now(),
          updateTime: Date.now()
        });
        uid = addRes.id;
        isNewUser = true;
      }

      return await buildLoginResult(uid, isNewUser);
    } catch (e) {
      if (e.code) throw e;
      throw ({
        code: ERROR_CODES.SYSTEM_ERROR.code,
        message: e.message || 'Apple 登录失败'
      });
    }
  },

  // 获取当前用户资料
  async getProfile() {
    const uid = await checkLogin(this);

    try {
      const userRes = await db.collection('uni-id-users')
        .doc(uid)
        .field({
          _id: true,
          nickname: true,
          avatar: true,
          phone: true,
          gender: true,
          role: true,
          familyIds: true,
          createTime: true,
          updateTime: true
        })
        .get();

      if (!userRes.data || userRes.data.length === 0) {
        throw ({
          code: ERROR_CODES.USER_NOT_FOUND.code,
          message: ERROR_CODES.USER_NOT_FOUND.message
        });
      }

      const user = userRes.data[0];
      if (user.phone) {
        user.phone = user.phone.replace(/(\d{3})\d{4}(\d{4})/, '$1****$2');
      }

      const familyIds = Array.isArray(user.familyIds) ? user.familyIds : [];
      user.familyIds = familyIds;
      user.familyId = familyIds[0] || '';

      if (user.familyId) {
        const memberRes = await db.collection('familyMember')
          .where({ familyId: user.familyId, userId: uid, isDeleted: false })
          .field({ role: true })
          .limit(1)
          .get();
        if (memberRes.data && memberRes.data.length > 0 && memberRes.data[0].role) {
          user.role = memberRes.data[0].role;
        }
      }

      return { code: 0, msg: 'success', data: user };
    } catch (e) {
      throw ({
        code: e.code || ERROR_CODES.DB_ERROR.code,
        message: e.message || ERROR_CODES.DB_ERROR.message
      });
    }
  },

  // 更新用户资料
  async updateProfile(data) {
    const uid = await checkLogin(this);

    if (!data || typeof data !== 'object') {
      throw ({
        code: ERROR_CODES.PARAM_ERROR.code,
        message: 'data 参数必填且为对象'
      });
    }

    const allowedFields = ['nickname', 'avatar', 'gender'];
    const updates = {};

    for (const field of allowedFields) {
      if (data[field] !== undefined) {
        if (field === 'gender' && typeof data[field] !== 'number') {
          throw ({ code: ERROR_CODES.PARAM_ERROR.code, message: 'gender 必须为数字(0:未知,1:男,2:女)' });
        }
        if ((field === 'nickname' || field === 'avatar') && typeof data[field] !== 'string') {
          throw ({ code: ERROR_CODES.PARAM_ERROR.code, message: `${field} 必须为字符串` });
        }
        if (field === 'nickname' && (!data[field].trim() || data[field].trim().length > 30)) {
          throw ({ code: ERROR_CODES.PARAM_ERROR.code, message: '昵称长度为 1-30 个字符' });
        }
        updates[field] = typeof data[field] === 'string' ? data[field].trim() : data[field];
      }
    }

    if (Object.keys(updates).length === 0) {
      throw ({ code: ERROR_CODES.PARAM_ERROR.code, message: '至少更新一个有效字段' });
    }

    try {
      await db.collection('uni-id-users').doc(uid).update({
        ...updates,
        updateTime: Date.now()
      });

      return { code: 0, msg: 'success', data: updates };
    } catch (e) {
      throw ({
        code: e.code || ERROR_CODES.DB_ERROR.code,
        message: e.message || ERROR_CODES.DB_ERROR.message
      });
    }
  },

  // 绑定手机号
  async bindPhone(phoneData) {
    const uid = await checkLogin(this);

    if (!phoneData || typeof phoneData !== 'object') {
      throw ({ code: ERROR_CODES.PARAM_ERROR.code, message: 'phoneData 参数必填' });
    }

    const { phone, code } = phoneData;
    const phoneReg = /^1[3-9]\d{9}$/;
    if (!phone || !phoneReg.test(phone)) {
      throw ({ code: ERROR_CODES.PARAM_ERROR.code, message: '手机号格式不正确' });
    }
    if (!code || !/^\d{6}$/.test(code)) {
      throw ({ code: ERROR_CODES.PARAM_ERROR.code, message: '验证码格式不正确' });
    }

    try {
      const codeRes = await db.collection('smsCode')
        .where({
          phone,
          code,
          used: false,
          expireTime: dbCmd.gt(Date.now())
        })
        .orderBy('createTime', 'desc')
        .limit(1)
        .get();

      if (!codeRes.data || codeRes.data.length === 0) {
        throw ({ code: ERROR_CODES.PARAM_ERROR.code, message: '验证码错误或已过期' });
      }

      // 检查手机号是否已被其他账号绑定
      const existPhone = await db.collection('uni-id-users')
        .where({ phone, _id: dbCmd.neq(uid), isDeleted: dbCmd.neq(true) })
        .limit(1)
        .get();
      if (existPhone.data && existPhone.data.length > 0) {
        throw ({ code: ERROR_CODES.BIND_PHONE_FAILED.code, message: '该手机号已被其他账号绑定' });
      }

      await db.collection('smsCode').doc(codeRes.data[0]._id).update({ used: true });
      await db.collection('uni-id-users').doc(uid).update({
        phone,
        mobile_confirmed: 1,
        updateTime: Date.now()
      });

      return { code: 0, msg: 'success' };
    } catch (e) {
      if (e.code) throw e;
      throw ({
        code: ERROR_CODES.BIND_PHONE_FAILED.code,
        message: e.message || ERROR_CODES.BIND_PHONE_FAILED.message
      });
    }
  },

  // 发送短信验证码（独立 smsCode 表 + 60秒频控 + uniCloud.sendSms 支持）
  async sendSmsCode(data) {
    if (!data || !data.phone) {
      throw ({ code: ERROR_CODES.PARAM_ERROR.code, message: '手机号必填' });
    }

    const phoneReg = /^1[3-9]\d{9}$/;
    if (!phoneReg.test(data.phone)) {
      throw ({ code: ERROR_CODES.PARAM_ERROR.code, message: '手机号格式不正确' });
    }

    try {
      const now = Date.now();
      // 60 秒频控，防短信轰炸
      const recentRes = await db.collection('smsCode')
        .where({
          phone: data.phone,
          createTime: dbCmd.gt(now - 60 * 1000)
        })
        .limit(1)
        .get();

      if (recentRes.data && recentRes.data.length > 0) {
        throw ({ code: ERROR_CODES.PARAM_ERROR.code, message: '发送过于频繁，请60秒后再试' });
      }

      const code = String(Math.floor(100000 + Math.random() * 900000));
      const expireTime = now + 5 * 60 * 1000;

      await db.collection('smsCode').add({
        phone: data.phone,
        code,
        expireTime,
        used: false,
        createTime: now
      });

      // 如果已配置 uniCloud 短信模板，则发送真实短信
      if (config.SMS_APPID && config.SMS_TEMPLATE_ID) {
        const smsRes = await uniCloud.sendSms({
          appid: config.SMS_APPID,
          phone: data.phone,
          templateId: config.SMS_TEMPLATE_ID,
          data: {
            name: config.SMS_SIGN_NAME,
            code,
            expMinute: '5'
          }
        });
        if (smsRes && smsRes.code && smsRes.code !== 0) {
          throw ({ code: ERROR_CODES.SYSTEM_ERROR.code, message: smsRes.errMsg || '短信发送失败' });
        }
      } else {
        console.log(`[SMS-DEV] 手机号: ${data.phone}, 验证码: ${code}（未配置 SMS_TEMPLATE_ID，仅日志输出）`);
      }

      return { code: 0, msg: '验证码已发送' };
    } catch (e) {
      if (e.code) throw e;
      throw ({
        code: ERROR_CODES.SYSTEM_ERROR.code,
        message: e.message || '发送验证码失败'
      });
    }
  },

  // 手机号验证码登录
  async phoneLogin(data) {
    if (!data || !data.phone || !data.code) {
      throw ({ code: ERROR_CODES.PARAM_ERROR.code, message: '手机号和验证码必填' });
    }

    const phoneReg = /^1[3-9]\d{9}$/;
    if (!phoneReg.test(data.phone)) {
      throw ({ code: ERROR_CODES.PARAM_ERROR.code, message: '手机号格式不正确' });
    }

    if (!/^\d{6}$/.test(data.code)) {
      throw ({ code: ERROR_CODES.PARAM_ERROR.code, message: '验证码格式不正确' });
    }

    try {
      const codeRes = await db.collection('smsCode')
        .where({
          phone: data.phone,
          code: data.code,
          used: false,
          expireTime: dbCmd.gt(Date.now())
        })
        .orderBy('createTime', 'desc')
        .limit(1)
        .get();

      if (!codeRes.data || codeRes.data.length === 0) {
        throw ({ code: ERROR_CODES.PARAM_ERROR.code, message: '验证码错误或已过期' });
      }

      await db.collection('smsCode').doc(codeRes.data[0]._id).update({ used: true });

      const userRes = await db.collection('uni-id-users')
        .where({ phone: data.phone, mobile_confirmed: 1, isDeleted: dbCmd.neq(true) })
        .limit(1)
        .get();

      let uid;
      let isNewUser = false;

      if (userRes.data && userRes.data.length > 0) {
        uid = userRes.data[0]._id;
      } else {
        const addRes = await db.collection('uni-id-users').add({
          phone: data.phone,
          mobile_confirmed: 1,
          nickname: '用户' + data.phone.slice(-4),
          avatar: '',
          familyIds: [],
          role: 'member',
          isDeleted: false,
          register_date: Date.now(),
          createTime: Date.now(),
          updateTime: Date.now()
        });
        uid = addRes.id;
        isNewUser = true;
      }

      return await buildLoginResult(uid, isNewUser);
    } catch (e) {
      if (e.code) throw e;
      throw ({
        code: ERROR_CODES.SYSTEM_ERROR.code,
        message: e.message || '登录失败'
      });
    }
  },

  // 手机号 + 密码注册（个人版免短信，安卓 App 与微信小程序通用）
  async passwordRegister(data) {
    const { phone, password, nickname } = data || {};
    const phoneReg = /^1[3-9]\d{9}$/;
    if (!phone || !phoneReg.test(String(phone).trim())) {
      throw ({ code: ERROR_CODES.PARAM_ERROR.code, message: '请输入正确的11位手机号' });
    }
    if (!password || typeof password !== 'string' || password.length < 6 || password.length > 32) {
      throw ({ code: ERROR_CODES.PARAM_ERROR.code, message: '密码长度需为 6-32 位' });
    }

    const cleanPhone = String(phone).trim();
    const cleanNickname = nickname && String(nickname).trim()
      ? String(nickname).trim().slice(0, 20)
      : ('家人' + cleanPhone.slice(-4));

    try {
      const existRes = await db.collection('uni-id-users')
        .where({ phone: cleanPhone, isDeleted: dbCmd.neq(true) })
        .limit(1)
        .get();

      if (existRes.data && existRes.data.length > 0) {
        throw ({ code: ERROR_CODES.PARAM_ERROR.code, message: '该手机号已注册，请直接登录' });
      }

      const { salt, hash } = hashPassword(password);
      const now = Date.now();
      const addRes = await db.collection('uni-id-users').add({
        phone: cleanPhone,
        mobile_confirmed: 1,
        passwordHash: hash,
        passwordSalt: salt,
        nickname: cleanNickname,
        avatar: '',
        familyIds: [],
        role: 'member',
        isDeleted: false,
        register_date: now,
        createTime: now,
        updateTime: now
      });

      return await buildLoginResult(addRes.id, true);
    } catch (e) {
      if (e.code) throw e;
      throw ({ code: ERROR_CODES.SYSTEM_ERROR.code, message: e.message || '注册失败' });
    }
  },

  // 手机号 + 密码登录（个人版免短信，安卓 App 与微信小程序通用）
  async passwordLogin(data) {
    const { phone, password } = data || {};
    const phoneReg = /^1[3-9]\d{9}$/;
    if (!phone || !phoneReg.test(String(phone).trim())) {
      throw ({ code: ERROR_CODES.PARAM_ERROR.code, message: '请输入正确的11位手机号' });
    }
    if (!password || typeof password !== 'string') {
      throw ({ code: ERROR_CODES.PARAM_ERROR.code, message: '请输入密码' });
    }

    const cleanPhone = String(phone).trim();

    try {
      const userRes = await db.collection('uni-id-users')
        .where({ phone: cleanPhone, isDeleted: dbCmd.neq(true) })
        .limit(1)
        .get();

      if (!userRes.data || userRes.data.length === 0) {
        throw ({ code: ERROR_CODES.USER_NOT_FOUND.code, message: '该手机号尚未注册，请先注册账号' });
      }

      const user = userRes.data[0];
      if (!user.passwordHash || !user.passwordSalt) {
        throw ({
          code: ERROR_CODES.PARAM_ERROR.code,
          message: '该账号尚未设置密码，请在微信小程序「我的 -> 绑定手机号与密码」中设置'
        });
      }

      if (!verifyPassword(password, user.passwordSalt, user.passwordHash)) {
        throw ({ code: ERROR_CODES.PARAM_ERROR.code, message: '手机号或密码错误' });
      }

      return await buildLoginResult(user._id, false);
    } catch (e) {
      if (e.code) throw e;
      throw ({ code: ERROR_CODES.SYSTEM_ERROR.code, message: e.message || '登录失败' });
    }
  },

  // 已登录用户绑定/修改手机号与密码（让微信小程序账号可以直接在安卓 App 登录）
  async setPhonePassword(data) {
    const uid = await checkLogin(this);
    const { phone, password } = data || {};
    const phoneReg = /^1[3-9]\d{9}$/;
    if (!phone || !phoneReg.test(String(phone).trim())) {
      throw ({ code: ERROR_CODES.PARAM_ERROR.code, message: '请输入正确的11位手机号' });
    }
    if (!password || typeof password !== 'string' || password.length < 6 || password.length > 32) {
      throw ({ code: ERROR_CODES.PARAM_ERROR.code, message: '密码长度需为 6-32 位' });
    }

    const cleanPhone = String(phone).trim();

    try {
      const existRes = await db.collection('uni-id-users')
        .where({ phone: cleanPhone, _id: dbCmd.neq(uid), isDeleted: dbCmd.neq(true) })
        .limit(1)
        .get();

      if (existRes.data && existRes.data.length > 0) {
        throw ({ code: ERROR_CODES.BIND_PHONE_FAILED.code, message: '该手机号已被其他账号使用' });
      }

      const { salt, hash } = hashPassword(password);
      await db.collection('uni-id-users').doc(uid).update({
        phone: cleanPhone,
        mobile_confirmed: 1,
        passwordHash: hash,
        passwordSalt: salt,
        updateTime: Date.now()
      });

      return {
        code: 0,
        msg: '绑定成功，现在可用此手机号和密码在安卓 App 登录',
        data: { phone: cleanPhone.replace(/(\d{3})\d{4}(\d{4})/, '$1****$2') }
      };
    } catch (e) {
      if (e.code) throw e;
      throw ({ code: ERROR_CODES.DB_ERROR.code, message: e.message || '设置失败' });
    }
  },

  // 退出登录
  async logout() {
    const token = this.getUniIdToken && this.getUniIdToken();
    if (token) {
      try {
        const userRes = await db.collection('uni-id-users')
          .where({ token })
          .limit(1)
          .get();
        if (userRes.data && userRes.data.length > 0) {
          await db.collection('uni-id-users').doc(userRes.data[0]._id).update({
            token: '',
            tokenExpired: 0,
            updateTime: Date.now()
          });
        }
      } catch (e) {
        // ignore
      }
    }
    return { code: 0, msg: 'success' };
  },

  // 注销账号（iOS App Store / 安卓应用商店 / 微信小程序审核强制要求）
  async deleteAccount() {
    const uid = await checkLogin(this);

    try {
      const now = Date.now();
      // 1. 清除账号隐私信息并标记已注销
      await db.collection('uni-id-users').doc(uid).update({
        nickname: '已注销用户',
        avatar: '',
        phone: '',
        mobile_confirmed: 0,
        wx_openid: '',
        wx_unionid: '',
        wx_app_openid: '',
        apple_openid: '',
        token: '',
        tokenExpired: 0,
        familyIds: [],
        isDeleted: true,
        deleteTime: now,
        updateTime: now
      });

      // 2. 解绑家族成员关联（保留家族族谱节点结构，仅清除 userId 关联）
      await db.collection('familyMember')
        .where({ userId: uid })
        .update({
          userId: '',
          updateTime: now
        });

      return { code: 0, msg: '账号已注销' };
    } catch (e) {
      throw ({
        code: e.code || ERROR_CODES.DB_ERROR.code,
        message: e.message || '注销失败'
      });
    }
  },

  // 兜底错误处理
  _beforeError(err) {
    console.error('[co-user] error:', JSON.stringify(err));
    return {
      code: err.code || -1,
      msg: err.message || '系统错误',
      message: err.message || '系统错误'
    };
  }
};
