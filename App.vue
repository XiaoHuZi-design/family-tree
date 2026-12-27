<script>
import { useUserStore } from '@/stores/userStore'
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
</style>
