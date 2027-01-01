<script>
import { useUserStore } from '@/stores/userStore'
import { useSettingsStore } from '@/stores/settingsStore'
import { checkAppUpdate } from '@/utils/app-updater'

export default {
  onLaunch(options) {
    // 捕获亲友点邀请链接带来的 inviteCode（避免跳转登录后丢失）
    let incomingInvite = options?.query?.inviteCode || ''
    // #ifdef H5
    if (!incomingInvite && typeof window !== 'undefined') {
      const m = window.location.href.match(/[?&]inviteCode=([A-Za-z0-9]+)/i)
      if (m && m[1]) incomingInvite = m[1]
    }
    // #endif
    if (incomingInvite) {
      uni.setStorageSync('pendingInviteCode', String(incomingInvite).trim().toUpperCase())
    }

    // 迁移旧 token 到 uniCloud 标准键名
    let uniToken = uni.getStorageSync('uni_id_token')
    const oldToken = uni.getStorageSync('token')
    if (!uniToken && oldToken) {
      uni.setStorageSync('uni_id_token', oldToken)
      uniToken = oldToken
      const oldExpired = uni.getStorageSync('tokenExpired')
      if (oldExpired) {
        uni.setStorageSync('uni_id_token_expired', oldExpired)
      }
    }

    // 初始化全局设置（如长辈大字模式）
    try {
      const settingsStore = useSettingsStore()
      settingsStore.initSettings()
    } catch (e) {
      console.warn('init settingsStore skipped:', e)
    }

    // 校验 token 是否已过期
    const expired = Number(uni.getStorageSync('uni_id_token_expired') || 0)
    const isExpired = expired > 0 && Date.now() > expired

    if (!uniToken || isExpired) {
      if (isExpired) {
        uni.removeStorageSync('uni_id_token')
        uni.removeStorageSync('uni_id_token_expired')
      }
      uni.reLaunch({ url: '/pages/login/login' })
      return
    }

    // 初始化全局用户状态
    try {
      const userStore = useUserStore()
      userStore.initFromStorage()
    } catch (e) {
      console.warn('init userStore skipped:', e)
    }

    // 安卓 App 启动后静默检测新版本（延迟 2 秒不阻塞首屏）
    // #ifdef APP-PLUS
    setTimeout(() => {
      checkAppUpdate(false)
    }, 2000)
    // #endif
  },
  onShow() {
    // App Show
  },
  onHide() {
    // App Hide
  }
}
</script>

<style lang="scss">
@import './uni.scss';
@import './styles/common.scss';

page {
  background-color: #F8F6F2;
  font-size: 28rpx;
  color: #2C2C2C;
  line-height: 1.6;
}

view, text, image, input, textarea, button, scroll-view {
  box-sizing: border-box;
}

/* 修复 H5 / WebView 下原生弹窗、输入框、Toast 与 Picker 字体遮挡与截断问题 */
/* #ifdef H5 */
uni-modal .uni-modal {
  width: 84% !important;
  max-width: 340px !important;
  border-radius: 16px !important;
  overflow: hidden !important;
}

uni-modal .uni-modal__hd {
  padding: 20px 20px 8px !important;
}

uni-modal .uni-modal__title {
  font-size: 17px !important;
  font-weight: 600 !important;
  line-height: 1.45 !important;
  color: #2C2C2C !important;
  word-break: break-word !important;
  white-space: normal !important;
}

uni-modal .uni-modal__bd {
  padding: 10px 20px 20px !important;
  font-size: 14px !important;
  line-height: 1.65 !important;
  color: #555555 !important;
  max-height: 48vh !important;
  overflow-y: auto !important;
  word-break: break-word !important;
  white-space: pre-wrap !important;
}

uni-modal .uni-modal__textarea {
  width: 100% !important;
  min-height: 46px !important;
  height: auto !important;
  padding: 10px 12px !important;
  margin-top: 6px !important;
  font-size: 15px !important;
  line-height: 1.5 !important;
  color: #2C2C2C !important;
  background-color: #F8F6F2 !important;
  border: 1px solid #E5E0D8 !important;
  border-radius: 10px !important;
  box-sizing: border-box !important;
}

uni-modal .uni-modal__ft {
  min-height: 48px !important;
  line-height: 48px !important;
}

uni-modal .uni-modal__btn {
  font-size: 15px !important;
  line-height: 48px !important;
  padding: 0 8px !important;
  white-space: nowrap !important;
  overflow: hidden !important;
  text-overflow: ellipsis !important;
}

uni-toast .uni-toast {
  max-width: 82vw !important;
  width: auto !important;
  min-width: 120px !important;
  padding: 12px 18px !important;
  border-radius: 12px !important;
}

uni-toast .uni-toast__content {
  font-size: 14px !important;
  line-height: 1.5 !important;
  word-break: break-word !important;
  white-space: normal !important;
}

uni-picker .uni-picker-header {
  height: 48px !important;
}

uni-picker .uni-picker-action {
  font-size: 15px !important;
  line-height: 48px !important;
  padding: 0 18px !important;
}

uni-actionsheet .uni-actionsheet__cell {
  font-size: 15px !important;
  line-height: 1.5 !important;
  padding: 14px 16px !important;
  height: auto !important;
}

html.elder-mode uni-modal .uni-modal__title {
  font-size: 20px !important;
}

html.elder-mode uni-modal .uni-modal__bd,
html.elder-mode uni-modal .uni-modal__btn,
html.elder-mode uni-toast .uni-toast__content,
html.elder-mode uni-actionsheet .uni-actionsheet__cell {
  font-size: 17px !important;
}
/* #endif */

/* 全局骨架屏流光动画 */
@keyframes ftShimmer {
  0% {
    background-position: 200% 0;
  }
  100% {
    background-position: -200% 0;
  }
}

.skeleton-shimmer {
  background: linear-gradient(90deg, #EFECE6 25%, #F8F6F2 50%, #EFECE6 75%);
  background-size: 200% 100%;
  animation: ftShimmer 1.4s ease-in-out infinite;
}

/* 适老化：长辈大字模式（兼容 App / H5 / 微信小程序） */
.elder-mode {
  font-size: 34rpx;
  line-height: 1.7;
}

.elder-mode .header-title,
.elder-mode .detail-name,
.elder-mode .nickname,
.elder-mode .cover-name {
  font-size: 46rpx !important;
}

.elder-mode .header-subtitle,
.elder-mode .family-label,
.elder-mode .cover-sub {
  font-size: 30rpx !important;
}

.elder-mode .section-title,
.elder-mode .card-title,
.elder-mode .card-name,
.elder-mode .c-name,
.elder-mode .item-text,
.elder-mode .chat-name,
.elder-mode .moment-text,
.elder-mode .info-value,
.elder-mode .logout-text {
  font-size: 36rpx !important;
  color: #1A1A1A !important;
}

.elder-mode .card-relation,
.elder-mode .section-count,
.elder-mode .stat-label,
.elder-mode .c-relation,
.elder-mode .info-label,
.elder-mode .empty-desc,
.elder-mode .state-text,
.elder-mode .search-input,
.elder-mode .header-pill-text,
.elder-mode .action-green {
  font-size: 30rpx !important;
}

.elder-mode .stat-num {
  font-size: 48rpx !important;
}

.elder-mode .menu-item,
.elder-mode .info-row,
.elder-mode .contact-card,
.elder-mode .chat-item {
  padding-top: 34rpx !important;
  padding-bottom: 34rpx !important;
}

.elder-mode .create-family-btn,
.elder-mode .join-family-btn,
.elder-mode .logout-btn {
  min-height: 104rpx !important;
}
</style>
