<template>
  <view class="mine-page" :class="{ 'elder-mode': settingsStore.elderMode }">
    <view class="header-section">
      <view class="header-content">
        <view class="user-area">
          <view class="avatar-touch" @tap="changeAvatar">
            <image
              v-if="userInfo && userInfo.avatar"
              class="avatar-img"
              :src="userInfo.avatar"
              mode="aspectFill"
            />
            <view v-else class="avatar-wrap">
              <text class="avatar-emoji">{{ (userInfo && userInfo.nickname || '?').charAt(0) }}</text>
            </view>
          </view>
          <view class="user-info">
            <text class="nickname" @tap="handleEditProfile">{{ (userInfo && userInfo.nickname) || '未登录' }}</text>
            <view class="tags">
              <view v-if="userInfo && userInfo.role === 'owner'" class="tag owner">族主</view>
              <view v-else-if="userInfo && userInfo.role === 'admin'" class="tag owner">管理员</view>
              <view class="tag gen">家族成员</view>
            </view>
          </view>
        </view>
        <text class="family-label" v-if="displayFamilyName">
          {{ displayFamilyName }} · {{ familyStats.totalMembers }}位成员
        </text>
        <text class="family-label" v-else>暂未加入家族</text>
      </view>
      <view class="header-curve"></view>
    </view>

    <!-- Stats cards -->
    <view class="stats-row">
      <view class="stat-card">
        <text class="stat-num">{{ familyStats.totalMembers }}</text>
        <text class="stat-label">家族成员</text>
      </view>
      <view class="stat-card">
        <text class="stat-num">{{ generationCount }}</text>
        <text class="stat-label">世代传承</text>
      </view>
      <view class="stat-card">
        <text class="stat-num">{{ momentsTotal }}</text>
        <text class="stat-label">家族动态</text>
      </view>
    </view>

    <!-- Elder Mode Care Switch -->
    <view class="care-section">
      <view class="care-card" @tap="onToggleElderMode">
        <view class="care-left">
          <view class="care-icon-wrap">
            <text class="care-icon">👵</text>
          </view>
          <view class="care-texts">
            <text class="care-title">长辈大字模式</text>
            <text class="care-desc">{{ settingsStore.elderMode ? '已开启 · 大字高对比更护眼' : '一键放大全站字号与按钮热区' }}</text>
          </view>
        </view>
        <switch
          :checked="settingsStore.elderMode"
          color="#2D8B4E"
          @change="onSwitchElderMode"
          @tap.stop
        />
      </view>
    </view>

    <!-- Menu -->
    <view class="menu-section">
      <view class="menu-card">
        <view
          class="menu-item"
          v-for="(item, idx) in menuItems"
          :key="item.action"
          :class="{ 'no-border': idx === menuItems.length - 1 }"
          @tap="handleMenu(item)"
        >
          <view class="item-left">
            <view class="item-icon-wrap" :style="{ background: item.iconBg }">
              <text class="item-icon">{{ item.icon }}</text>
            </view>
            <text class="item-text">{{ item.label }}</text>
          </view>
          <text class="item-arrow">›</text>
        </view>
      </view>
    </view>

    <view class="logout-section">
      <view class="logout-btn" @tap="handleLogout">
        <text class="logout-text">退出登录</text>
      </view>
      <view class="delete-account-link" @tap="handleDeleteAccount">
        <text class="delete-account-text">注销账号</text>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { onShow, onPullDownRefresh } from '@dcloudio/uni-app'
import { useUserStore } from '@/stores/userStore'
import { useFamilyStore } from '@/stores/familyStore'
import { useSettingsStore } from '@/stores/settingsStore'
import { familyApi, getCurrentFamilyId } from '@/api/family'
import { getMoments } from '@/api/moments'
import { uploadAvatar, setPhonePassword } from '@/api/user'
import { checkAppUpdate } from '@/utils/app-updater'

const userStore = useUserStore()
const familyStore = useFamilyStore()
const settingsStore = useSettingsStore()

const momentsTotal = ref(0)
const familyStats = ref({
  totalMembers: 0,
  generationCounts: {} as Record<number, number>,
  familyName: ''
})

const userInfo = computed(() => userStore.userInfo)

const displayFamilyName = computed(() => {
  if (!getCurrentFamilyId()) return ''
  return familyStats.value.familyName || familyStore.familyName || userInfo.value?.familyName || '我的家族'
})

const generationCount = computed(() => Object.keys(familyStats.value.generationCounts).length)

const menuItems = [
  { icon: '📝', label: '编辑个人资料', iconBg: 'linear-gradient(135deg, #4facfe, #00f2fe)', action: 'editProfile' },
  { icon: '🔐', label: '绑定手机号与密码（同步App）', iconBg: 'linear-gradient(135deg, #fa709a, #fee140)', action: 'bindPassword' },
  { icon: '👨‍👩‍👧', label: '家族管理与邀请码', iconBg: 'linear-gradient(135deg, #43e97b, #38f9d7)', action: 'familyManage' },
  { icon: '🖼️', label: '族谱长图与数据备份', iconBg: 'linear-gradient(135deg, #ff9a9e, #fad0c4)', action: 'familyExport' },
  { icon: '📄', label: '用户协议与隐私政策', iconBg: 'linear-gradient(135deg, #f6d365, #fda085)', action: 'legal' },
  { icon: '🧹', label: '清除缓存', iconBg: 'linear-gradient(135deg, #667eea, #764ba2)', action: 'clearCache' },
  { icon: '🔄', label: '检查更新', iconBg: 'linear-gradient(135deg, #2D8B4E, #4CAF50)', action: 'checkUpdate' },
  { icon: 'ℹ️', label: '关于家族树', iconBg: 'linear-gradient(135deg, #30cfd0, #330867)', action: 'about' }
]

const fetchAllData = async () => {
  await userStore.fetchProfile()
  try {
    const [stats, momentsRes] = await Promise.all([
      familyApi.getFamilyStats(),
      getMoments({ page: 1, pageSize: 1 })
    ])
    if (stats) familyStats.value = stats
    if (momentsRes.code === 0) momentsTotal.value = momentsRes.data.total || 0
  } catch (error) {
    console.error('Failed to fetch mine stats:', error)
  }
}

const changeAvatar = () => {
  uni.chooseImage({
    count: 1,
    sizeType: ['compressed'],
    sourceType: ['album', 'camera'],
    success: async (res) => {
      const filePath = Array.isArray(res.tempFilePaths) ? res.tempFilePaths[0] : res.tempFilePaths
      if (!filePath) return
      uni.showLoading({ title: '上传头像...', mask: true })
      const upRes = await uploadAvatar(filePath)
      if (upRes.code === 0 && upRes.data?.url) {
        const updRes = await userStore.updateProfile({ avatar: upRes.data.url })
        uni.hideLoading()
        if (updRes.code === 0) {
          uni.showToast({ title: '头像已更新', icon: 'success' })
        } else {
          uni.showToast({ title: updRes.msg || '头像保存失败', icon: 'none' })
        }
      } else {
        uni.hideLoading()
        uni.showToast({ title: upRes.msg || '上传失败', icon: 'none' })
      }
    }
  })
}

const handleEditProfile = () => {
  uni.showModal({
    title: '修改昵称',
    editable: true,
    content: userInfo.value?.nickname || '',
    placeholderText: '请输入新的昵称',
    confirmColor: '#2D8B4E',
    success: async (res) => {
      if (!res.confirm || !res.content?.trim()) return
      uni.showLoading({ title: '保存中...', mask: true })
      const updRes = await userStore.updateProfile({ nickname: res.content.trim() })
      uni.hideLoading()
      if (updRes.code === 0) {
        uni.showToast({ title: '昵称已更新', icon: 'success' })
      } else {
        uni.showToast({ title: updRes.msg || '修改失败', icon: 'none' })
      }
    }
  })
}

const handleBindPhonePassword = () => {
  uni.showModal({
    title: '输入手机号',
    editable: true,
    placeholderText: '请输入11位手机号',
    confirmText: '下一步',
    confirmColor: '#2D8B4E',
    success: (phoneRes) => {
      if (!phoneRes.confirm) return
      const phone = (phoneRes.content || '').trim()
      if (!/^1[3-9]\d{9}$/.test(phone)) {
        uni.showToast({ title: '手机号格式不正确', icon: 'none' })
        return
      }
      uni.showModal({
        title: '设置登录密码',
        editable: true,
        placeholderText: '请输入6位以上密码',
        confirmText: '确认绑定',
        confirmColor: '#2D8B4E',
        success: async (pwdRes) => {
          if (!pwdRes.confirm) return
          const pwd = (pwdRes.content || '').trim()
          if (pwd.length < 6) {
            uni.showToast({ title: '密码至少需要 6 位', icon: 'none' })
            return
          }
          uni.showLoading({ title: '绑定中...', mask: true })
          const res = await setPhonePassword({ phone, password: pwd })
          uni.hideLoading()
          if (res.code === 0) {
            await userStore.fetchProfile()
            uni.showToast({ title: '绑定成功，App 可直接登录', icon: 'none', duration: 2200 })
          } else {
            uni.showToast({ title: res.msg || '绑定失败', icon: 'none' })
          }
        }
      })
    }
  })
}

const onToggleElderMode = () => {
  const next = settingsStore.toggleElderMode()
  uni.showToast({
    title: next ? '已开启长辈大字模式' : '已恢复标准字号',
    icon: 'none'
  })
}

const onSwitchElderMode = (e: any) => {
  const enabled = !!e?.detail?.value
  settingsStore.setElderMode(enabled)
  uni.showToast({
    title: enabled ? '已开启长辈大字模式' : '已恢复标准字号',
    icon: 'none'
  })
}

const handleMenu = (item: any) => {
  switch (item.action) {
    case 'editProfile':
      uni.showActionSheet({
        itemList: ['修改昵称', '更换头像'],
        success: (res) => {
          if (res.tapIndex === 0) handleEditProfile()
          else changeAvatar()
        }
      })
      break
    case 'bindPassword':
      handleBindPhonePassword()
      break
    case 'familyManage':
      uni.navigateTo({ url: '/pages/mine/family-manage' })
      break
    case 'familyExport':
      uni.navigateTo({ url: '/pages/mine/family-export' })
      break
    case 'legal':
      uni.navigateTo({ url: '/pages/legal/agreement?type=privacy' })
      break
    case 'clearCache':
      uni.showModal({
        title: '清除缓存',
        content: '确定要清除本地缓存数据吗？（不会退出登录）',
        confirmColor: '#2D8B4E',
        success: (res) => {
          if (res.confirm) {
            const token = uni.getStorageSync('uni_id_token')
            const expired = uni.getStorageSync('uni_id_token_expired')
            const info = uni.getStorageSync('userInfo')
            const famId = uni.getStorageSync('currentFamilyId')
            const elder = uni.getStorageSync('elderMode')
            uni.clearStorageSync()
            if (token) uni.setStorageSync('uni_id_token', token)
            if (expired) uni.setStorageSync('uni_id_token_expired', expired)
            if (info) uni.setStorageSync('userInfo', info)
            if (famId) uni.setStorageSync('currentFamilyId', famId)
            if (elder) uni.setStorageSync('elderMode', elder)
            uni.showToast({ title: '缓存已清除', icon: 'success' })
          }
        }
      })
      break
    case 'checkUpdate':
      checkAppUpdate(true)
      break
    case 'about':
      uni.showModal({
        title: '关于家族树',
        content: '家族树 v1.1.1\n连接家族，传承记忆\n\n支持可视化血缘树图、智能防重关联与无损合并、智能称谓推算、生日与追思提醒、族谱长图与JSON备份、长辈大字模式、通讯录、坟位导航、家族朋友圈与群聊。',
        showCancel: false,
        confirmColor: '#2D8B4E'
      })
      break
  }
}

const handleLogout = () => {
  uni.showModal({
    title: '退出登录',
    content: '确定要退出当前账号吗？',
    confirmColor: '#E74C3C',
    success: async (res) => {
      if (res.confirm) {
        await userStore.logout()
        familyStore.resetState()
        uni.reLaunch({ url: '/pages/login/login' })
      }
    }
  })
}

const handleDeleteAccount = () => {
  uni.showModal({
    title: '永久注销账号',
    content: '注销后将清除您的个人账号凭证、手机号与绑定信息且无法恢复，家族树中的既有族谱结构将保留。确定继续吗？',
    confirmText: '确认注销',
    confirmColor: '#E74C3C',
    success: async (res) => {
      if (!res.confirm) return
      uni.showLoading({ title: '正在注销...', mask: true })
      const delRes = await userStore.deleteAccount()
      uni.hideLoading()
      if (delRes.code === 0) {
        familyStore.resetState()
        uni.showToast({ title: '账号已注销', icon: 'success' })
        setTimeout(() => {
          uni.reLaunch({ url: '/pages/login/login' })
        }, 800)
      } else {
        uni.showToast({ title: delRes.msg || '注销失败，请稍后再试', icon: 'none' })
      }
    }
  })
}

onShow(() => {
  fetchAllData()
})

onPullDownRefresh(async () => {
  await fetchAllData()
  uni.stopPullDownRefresh()
})
</script>

<style lang="scss" scoped>
.mine-page {
  min-height: 100vh;
  background: #F8F6F2;
  padding-bottom: 48rpx;
}

.header-section {
  position: relative;
  background: linear-gradient(135deg, #2D8B4E 0%, #4CAF50 100%);
  padding: 48rpx 36rpx 60rpx;
  border-radius: 0 0 40rpx 40rpx;

  .header-content {
    .user-area {
      display: flex;
      align-items: center;
    }

    .avatar-img {
      width: 120rpx;
      height: 120rpx;
      border-radius: 50%;
      border: 4rpx solid rgba(255, 255, 255, 0.45);
      box-shadow: 0 8rpx 24rpx rgba(0, 0, 0, 0.15);
    }

    .avatar-wrap {
      width: 120rpx;
      height: 120rpx;
      border-radius: 50%;
      background: rgba(255, 255, 255, 0.25);
      display: flex;
      align-items: center;
      justify-content: center;
      border: 4rpx solid rgba(255, 255, 255, 0.45);
      box-shadow: 0 8rpx 24rpx rgba(0, 0, 0, 0.15);

      .avatar-emoji { font-size: 52rpx; color: #FFFFFF; font-weight: bold; }
    }

    .user-info {
      margin-left: 24rpx;

      .nickname {
        display: block;
        font-size: 40rpx;
        font-weight: bold;
        color: #FFFFFF;
        text-shadow: 0 2rpx 8rpx rgba(0, 0, 0, 0.1);
      }

      .tags {
        display: flex;
        gap: 12rpx;
        margin-top: 12rpx;

        .tag {
          padding: 6rpx 18rpx;
          border-radius: 16rpx;
          font-size: 22rpx;

          &.owner { background: rgba(255, 255, 255, 0.3); color: #FFFFFF; }
          &.gen { background: rgba(255, 255, 255, 0.16); color: rgba(255, 255, 255, 0.92); }
        }
      }
    }

    .family-label {
      display: block;
      margin-top: 20rpx;
      margin-left: 144rpx;
      font-size: 26rpx;
      color: rgba(255, 255, 255, 0.85);
    }
  }

  .header-curve {
    position: absolute;
    bottom: -1rpx;
    left: 0; right: 0;
    height: 40rpx;
    background: #F8F6F2;
    border-radius: 40rpx 40rpx 0 0;
  }
}

.stats-row {
  display: flex;
  padding: 28rpx 24rpx;
  gap: 16rpx;
  margin-top: -20rpx;
  position: relative;
  z-index: 2;

  .stat-card {
    flex: 1;
    background: #FFFFFF;
    border-radius: 20rpx;
    padding: 28rpx 20rpx;
    display: flex;
    flex-direction: column;
    align-items: center;
    box-shadow: 0 4rpx 20rpx rgba(0, 0, 0, 0.06);

    .stat-num { font-size: 40rpx; font-weight: bold; color: #2D8B4E; }
    .stat-label { font-size: 22rpx; color: #999; margin-top: 8rpx; }
  }
}

.care-section {
  padding: 0 24rpx 20rpx;

  .care-card {
    background: linear-gradient(135deg, #FFFDF8 0%, #F2F9F4 100%);
    border: 2rpx solid #D5EBDC;
    border-radius: 24rpx;
    padding: 24rpx 28rpx;
    display: flex;
    align-items: center;
    justify-content: space-between;
    box-shadow: 0 4rpx 16rpx rgba(45, 139, 78, 0.08);
  }

  .care-left {
    display: flex;
    align-items: center;
    flex: 1;
    min-width: 0;
    margin-right: 16rpx;
  }

  .care-icon-wrap {
    width: 68rpx;
    height: 68rpx;
    border-radius: 18rpx;
    background: linear-gradient(135deg, #2D8B4E, #56B870);
    display: flex;
    align-items: center;
    justify-content: center;
    margin-right: 20rpx;
    flex-shrink: 0;
  }

  .care-icon {
    font-size: 36rpx;
  }

  .care-texts {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .care-title {
    font-size: 32rpx;
    font-weight: 700;
    color: #1F3B29;
  }

  .care-desc {
    font-size: 23rpx;
    color: #5C7A67;
    margin-top: 4rpx;
  }
}

.menu-section {
  padding: 0 24rpx;

  .menu-card {
    background: #FFFFFF;
    border-radius: 24rpx;
    overflow: hidden;
    box-shadow: 0 2rpx 16rpx rgba(0, 0, 0, 0.04);
  }
}

.menu-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 28rpx;
  border-bottom: 1rpx solid #F5F2EE;

  &.no-border { border-bottom: none; }
  &:active { background: #FAFAF8; }

  .item-left {
    display: flex;
    align-items: center;

    .item-icon-wrap {
      width: 56rpx;
      height: 56rpx;
      border-radius: 14rpx;
      display: flex;
      align-items: center;
      justify-content: center;
      margin-right: 20rpx;

      .item-icon { font-size: 28rpx; }
    }

    .item-text { font-size: 30rpx; color: #2C2C2C; font-weight: 500; }
  }

  .item-arrow { font-size: 40rpx; color: #CCC; }
}

.logout-section {
  padding: 36rpx 24rpx 20rpx;

  .logout-btn {
    background: #FFFFFF;
    border-radius: 24rpx;
    padding: 28rpx;
    display: flex;
    align-items: center;
    justify-content: center;
    box-shadow: 0 2rpx 16rpx rgba(0, 0, 0, 0.04);

    &:active { background: #FFF5F5; }

    .logout-text { font-size: 30rpx; color: #E74C3C; font-weight: 500; }
  }

  .delete-account-link {
    margin-top: 28rpx;
    text-align: center;
    padding: 12rpx;

    .delete-account-text {
      font-size: 24rpx;
      color: #999;
      text-decoration: underline;
    }
  }
}
</style>
