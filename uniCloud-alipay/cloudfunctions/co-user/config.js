'use strict';

/**
 * co-user 生产配置
 * 上线前请务必在 uniCloud 控制台或此处填入真实密钥（切勿将真实 AppSecret 提交到公开 Git 仓库）
 */
module.exports = {
  // 微信小程序 AppID & AppSecret（微信公众平台 -> 开发管理 -> 开发设置）
  WX_MP_APPID: process.env.WX_MP_APPID || 'wx0484fcf174e1c96c',
  WX_MP_SECRET: process.env.WX_MP_SECRET || '',

  // 微信开放平台移动应用（App 微信登录用，open.weixin.qq.com）
  WX_APP_APPID: process.env.WX_APP_APPID || '',
  WX_APP_SECRET: process.env.WX_APP_SECRET || '',

  // uniCloud 短信配置（DCloud 开发者中心 -> 短信服务）
  SMS_APPID: process.env.SMS_APPID || '',
  SMS_TEMPLATE_ID: process.env.SMS_TEMPLATE_ID || '',
  SMS_SIGN_NAME: process.env.SMS_SIGN_NAME || '家族树',

  // 是否允许开发模式降级（上线生产请设为 false）
  ALLOW_DEV_FALLBACK: process.env.NODE_ENV !== 'production'
};
