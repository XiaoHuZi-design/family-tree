<template>
  <view class="login-page">
    <!-- 顶部品牌区 -->
    <view class="brand-section">
      <view class="logo-wrapper">
        <image class="brand-logo" src="/static/icons/android-192.png" mode="aspectFill" />
      </view>
      <text class="app-name">家族树</text>
      <text class="slogan">连接家族，传承记忆</text>
    </view>

    <!-- 底部登录卡片 -->
    <view class="login-section">
      <view v-if="pendingInviteCode" class="invite-banner">
        <text class="invite-banner-text">🎉 受邀加入家族（邀请码 {{ pendingInviteCode }}），注册/登录后自动进入</text>
      </view>
      <view class="login-card">
        <!-- 微信小程序：个人小程序免费自带微信一键登录 -->
        <!-- #ifdef MP-WEIXIN -->
        <button
          class="login-btn wechat-btn"
          :disabled="loginLoading"
          @tap="handleWechatMpLogin"
        >
          <text>{{ loginLoading ? '登录中...' : '微信一键登录' }}</text>
        </button>

        <view class="divider">
          <view class="divider-line"></view>
          <text class="divider-text">或使用手机号密码</text>
          <view class="divider-line"></view>
        </view>
        <!-- #endif -->

        <!-- 模式切换：登录 / 注册（免短信验证码，安卓 App 与小程序通用） -->
        <view class="mode-tabs">
          <view class="mode-tab" :class="{ active: mode === 'login' }" @tap="mode = 'login'">
            <text class="mode-text">密码登录</text>
          </view>
          <view class="mode-tab" :class="{ active: mode === 'register' }" @tap="mode = 'register'">
            <text class="mode-text">新用户注册</text>
          </view>
        </view>

        <view class="phone-form">
          <view v-if="mode === 'register'" class="input-row">
            <input
              class="form-input"
              v-model="nickname"
              placeholder="怎么称呼你（如：张小明，选填）"
              maxlength="20"
            />
          </view>

          <view class="input-row">
            <input
              class="form-input"
              v-model="phone"
              placeholder="请输入11位手机号"
              maxlength="11"
              type="number"
            />
          </view>

          <view class="input-row">
            <input
              class="form-input"
              v-model="password"
              :placeholder="mode === 'register' ? '请设置6位以上登录密码' : '请输入登录密码'"
              maxlength="32"
              password
            />
          </view>

          <view v-if="mode === 'register'" class="input-row">
            <input
              class="form-input"
              v-model="confirmPassword"
              placeholder="请再次确认密码"
              maxlength="32"
              password
            />
          </view>

          <button
            class="submit-btn"
            :disabled="loginLoading"
            @tap="handlePasswordSubmit"
          >
            <text>{{ loginLoading ? '请稍候...' : (mode === 'register' ? '立即注册并登录' : '登录') }}</text>
          </button>

          <text class="mode-hint">
            {{ mode === 'register' ? '注册后安卓 App 与微信小程序通用此账号' : '若在小程序微信登录过，可在「我的」设置密码同步到安卓 App' }}
          </text>
        </view>
      </view>

      <!-- 隐私协议勾选 -->
      <view class="agreement-section">
        <view class="custom-checkbox" @tap="toggleAgreement">
          <view class="checkbox-box" :class="{ checked: agreed }">
            <text v-if="agreed" class="check-mark">✓</text>
          </view>
          <text class="agreement-text">已阅读并同意</text>
          <text class="agreement-link" @tap.stop="openAgreement">《用户协议》</text>
          <text class="agreement-text">和</text>
          <text class="agreement-link" @tap.stop="openPrivacy">《隐私政策》</text>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useUserStore } from '@/stores/userStore'
import { wxLogin } from '@/api/user'

const userStore = useUserStore()

const mode = ref<'login' | 'register'>('login')
const pendingInviteCode = ref(String(uni.getStorageSync('pendingInviteCode') || '').trim().toUpperCase())
if (pendingInviteCode.value) {
  // 受邀新亲友默认切到「新用户注册」，减少一次点击
  mode.value = 'register'
}
const nickname = ref('')
const phone = ref('')
const password = ref('')
const confirmPassword = ref('')
const agreed = ref(false)
const loginLoading = ref(false)

const ensureAgreed = (onAccepted?: () => void): boolean => {
  if (!agreed.value) {
    uni.showModal({
      title: '用户协议与隐私政策',
      content: '请先阅读并同意《用户协议》和《隐私政策》后再登录使用家族树。',
      confirmText: '同意',
      confirmColor: '#2D8B4E',
      success: (res) => {
        if (res.confirm) {
          agreed.value = true
          if (onAccepted) onAccepted()
        }
      }
    })
    return false
  }
  return true
}

const navigateAfterLogin = () => {
  const code = String(uni.getStorageSync('pendingInviteCode') || '').trim().toUpperCase()
  if (code) {
    uni.reLaunch({ url: `/pages/family-tree/join-family?inviteCode=${code}` })
  } else {
    uni.switchTab({ url: '/pages/family-tree/family-tree' })
  }
}

const finishLogin = (token: string, userInfo: any, tokenExpired?: number) => {
  userStore.setLoginData(token, userInfo, tokenExpired)
  uni.showToast({ title: '登录成功', icon: 'success' })
  setTimeout(navigateAfterLogin, 400)
}

const handleWechatMpLogin = async () => {
  if (!ensureAgreed(() => handleWechatMpLogin()) || loginLoading.value) return
  loginLoading.value = true

  try {
    const loginRes = await new Promise<UniApp.LoginRes>((resolve, reject) => {
      uni.login({ provider: 'weixin', success: resolve, fail: reject })
    })

    if (!loginRes.code) {
      uni.showToast({ title: '微信登录失败，请重试', icon: 'none' })
      return
    }

    const res = await wxLogin(loginRes.code)
    if (res.code === 0 && res.data?.token) {
      finishLogin(res.data.token, res.data.userInfo, res.data.tokenExpired)
    } else {
      uni.showToast({ title: res.msg || '微信登录失败', icon: 'none' })
    }
  } catch (e: any) {
    uni.showToast({ title: e?.message || '微信登录失败', icon: 'none' })
  } finally {
    loginLoading.value = false
  }
}

const handlePasswordSubmit = async () => {
  if (!ensureAgreed(() => handlePasswordSubmit()) || loginLoading.value) return

  const cleanPhone = phone.value.trim()
  if (!/^1[3-9]\d{9}$/.test(cleanPhone)) {
    uni.showToast({ title: '请输入正确的11位手机号', icon: 'none' })
    return
  }

  if (!password.value || password.value.length < 6) {
    uni.showToast({ title: '密码至少需要 6 位', icon: 'none' })
    return
  }

  if (mode.value === 'register' && password.value !== confirmPassword.value) {
    uni.showToast({ title: '两次输入的密码不一致', icon: 'none' })
    return
  }

  loginLoading.value = true
  try {
    const res = mode.value === 'register'
      ? await userStore.registerWithPassword({
          phone: cleanPhone,
          password: password.value,
          nickname: nickname.value.trim()
        })
      : await userStore.loginWithPassword({
          phone: cleanPhone,
          password: password.value
        })

    if (res.code === 0 && res.data?.token) {
      uni.showToast({ title: mode.value === 'register' ? '注册成功' : '登录成功', icon: 'success' })
      setTimeout(navigateAfterLogin, 400)
    } else {
      uni.showToast({ title: res.msg || '操作失败', icon: 'none', duration: 2500 })
    }
  } catch (e: any) {
    uni.showToast({ title: e?.message || '网络异常，请重试', icon: 'none' })
  } finally {
    loginLoading.value = false
  }
}

const toggleAgreement = () => {
  agreed.value = !agreed.value
}

const openAgreement = () => {
  uni.navigateTo({ url: '/pages/legal/agreement?type=user' })
}

const openPrivacy = () => {
  uni.navigateTo({ url: '/pages/legal/agreement?type=privacy' })
}
</script>

<style scoped lang="scss">
.login-page {
  min-height: 100vh;
  background: linear-gradient(135deg, #2D8B4E 0%, #4CAF50 100%);
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: calc(96rpx + env(safe-area-inset-top)) 40rpx calc(64rpx + env(safe-area-inset-bottom));
  box-sizing: border-box;
}

.brand-section {
  display: flex;
  flex-direction: column;
  align-items: center;
  animation: slideInFromTop 0.6s ease-out;
}

.logo-wrapper {
  margin-bottom: 24rpx;
}

.brand-logo {
  width: 148rpx;
  height: 148rpx;
  border-radius: 34rpx;
  border: 4rpx solid rgba(255, 255, 255, 0.45);
  box-shadow: 0 12rpx 32rpx rgba(0, 0, 0, 0.18);
}

.app-name {
  font-size: 46rpx;
  font-weight: bold;
  color: #FFFFFF;
  letter-spacing: 8rpx;
  margin-bottom: 12rpx;
}

.slogan {
  font-size: 26rpx;
  color: rgba(255, 255, 255, 0.85);
  letter-spacing: 2rpx;
}

.login-section {
  animation: slideInFromBottom 0.6s ease-out;
}

.invite-banner {
  background: rgba(255, 255, 255, 0.22);
  border: 2rpx solid rgba(255, 255, 255, 0.45);
  border-radius: 20rpx;
  padding: 18rpx 24rpx;
  margin-bottom: 20rpx;
  text-align: center;

  .invite-banner-text {
    font-size: 24rpx;
    color: #FFFFFF;
    font-weight: 500;
  }
}

.login-card {
  background-color: #FFFFFF;
  border-radius: 32rpx;
  padding: 40rpx 36rpx 36rpx;
  box-shadow: 0 16rpx 48rpx rgba(0, 0, 0, 0.12);
  margin-bottom: 32rpx;
}

.login-btn {
  width: 100%;
  height: 92rpx;
  border-radius: 46rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 30rpx;
  font-weight: 600;
  border: none;

  &::after { border: none; }
}

.wechat-btn {
  background-color: #07C160;
  color: #FFFFFF;
}

.divider {
  display: flex;
  align-items: center;
  gap: 16rpx;
  margin: 28rpx 0 20rpx;

  .divider-line {
    flex: 1;
    height: 1rpx;
    background: #EAE6E0;
  }

  .divider-text {
    font-size: 22rpx;
    color: #999;
  }
}

.mode-tabs {
  display: flex;
  background: #F4F2EE;
  border-radius: 40rpx;
  padding: 6rpx;
  margin-bottom: 24rpx;

  .mode-tab {
    flex: 1;
    height: 72rpx;
    border-radius: 36rpx;
    display: flex;
    align-items: center;
    justify-content: center;

    .mode-text {
      font-size: 28rpx;
      color: #666;
    }

    &.active {
      background: #FFFFFF;
      box-shadow: 0 2rpx 8rpx rgba(0, 0, 0, 0.06);

      .mode-text {
        color: #2D8B4E;
        font-weight: 600;
      }
    }
  }
}

.input-row {
  margin-bottom: 20rpx;
}

.form-input {
  width: 100%;
  height: 88rpx;
  background-color: #F8F6F2;
  border-radius: 44rpx;
  padding: 0 32rpx;
  font-size: 28rpx;
  color: #2C2C2C;
  box-sizing: border-box;
}

.submit-btn {
  width: 100%;
  height: 92rpx;
  background-color: #2D8B4E;
  color: #FFFFFF;
  border-radius: 46rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 30rpx;
  font-weight: 600;
  border: none;
  margin-top: 8rpx;

  &::after { border: none; }
}

.mode-hint {
  display: block;
  text-align: center;
  font-size: 22rpx;
  color: #999;
  margin-top: 18rpx;
  line-height: 1.5;
}

.agreement-section {
  padding: 0 12rpx;
}

.custom-checkbox {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
}

.checkbox-box {
  width: 34rpx;
  height: 34rpx;
  border: 2rpx solid rgba(255, 255, 255, 0.75);
  border-radius: 8rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  margin-right: 10rpx;
  background-color: rgba(255, 255, 255, 0.12);

  &.checked {
    background-color: #FFFFFF;
    border-color: #FFFFFF;
  }
}

.check-mark {
  font-size: 22rpx;
  color: #2D8B4E;
  font-weight: bold;
  line-height: 1;
}

.agreement-text {
  font-size: 24rpx;
  color: rgba(255, 255, 255, 0.9);
  margin-right: 4rpx;
}

.agreement-link {
  font-size: 24rpx;
  color: #FFFFFF;
  text-decoration: underline;
}

@keyframes slideInFromTop {
  from { opacity: 0; transform: translateY(-40rpx); }
  to { opacity: 1; transform: translateY(0); }
}

@keyframes slideInFromBottom {
  from { opacity: 0; transform: translateY(40rpx); }
  to { opacity: 1; transform: translateY(0); }
}
</style>
