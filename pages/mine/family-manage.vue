<template>
  <view class="manage-page">
    <!-- 当前家族卡片 -->
    <view v-if="currentFamily" class="card current-card">
      <view class="card-header">
        <text class="family-name">{{ currentFamily.familyName }}</text>
        <text class="role-badge">{{ roleLabel(currentFamily.myRole || currentFamily.role) }}</text>
      </view>
      <text class="family-desc">{{ currentFamily.description || '记录家族故事，传承血脉记忆' }}</text>

      <view class="invite-box">
        <view class="invite-left">
          <text class="invite-label">家族邀请码</text>
          <text class="invite-code">{{ currentFamily.inviteCode || '生成中...' }}</text>
        </view>
        <view class="invite-actions">
          <view class="pill-btn primary" @tap="copyInviteCode">
            <text class="pill-text">复制邀请</text>
          </view>
          <view
            v-if="canManage"
            class="pill-btn"
            @tap="refreshInviteCode"
          >
            <text class="pill-text-dark">刷新</text>
          </view>
        </view>
      </view>

      <view v-if="canManage" class="manage-row" @tap="editFamilyName">
        <text class="manage-label">修改家族名称</text>
        <text class="manage-arrow">›</text>
      </view>
      <view class="manage-row" @tap="goFamilyExport">
        <text class="manage-label">🖼️ 导出族谱长图 / JSON 备份</text>
        <text class="manage-arrow">›</text>
      </view>
    </view>

    <!-- 我的家族列表（支持多家族切换） -->
    <view class="card">
      <view class="section-title">我加入的家族（{{ myFamilies.length }}）</view>
      <view v-if="myFamilies.length === 0" class="empty-tip">暂未加入任何家族</view>
      <view
        v-for="fam in myFamilies"
        :key="fam._id"
        class="family-item"
        :class="{ active: fam._id === activeFamilyId }"
        @tap="switchToFamily(fam)"
      >
        <view class="fam-left">
          <text class="fam-title">{{ fam.familyName }}</text>
          <text class="fam-meta">{{ fam.memberCount }}位成员 · {{ roleLabel(fam.role) }}</text>
        </view>
        <text v-if="fam._id === activeFamilyId" class="active-tag">当前</text>
        <text v-else class="switch-tag">切换</text>
      </view>
    </view>

    <!-- 快捷操作 -->
    <view class="action-buttons">
      <view class="big-btn primary" @tap="handleCreateFamily">
        <text class="big-btn-text">创建新家族</text>
      </view>
      <view class="big-btn outline" @tap="handleJoinByCode">
        <text class="big-btn-text-green">输入邀请码加入家族</text>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { useFamilyStore } from '@/stores/familyStore'
import familyApi, { getCurrentFamilyId, type FamilyInfo } from '@/api/family'
import { buildInviteShareText } from '@/utils/kinship'

const familyStore = useFamilyStore()
const currentFamily = ref<FamilyInfo | null>(null)
const myFamilies = ref<FamilyInfo[]>([])
const activeFamilyId = ref('')

const canManage = computed(() => {
  const role = currentFamily.value?.myRole || currentFamily.value?.role
  return role === 'owner' || role === 'admin'
})

const roleLabel = (role?: string) => {
  if (role === 'owner') return '族主'
  if (role === 'admin') return '管理员'
  return '成员'
}

const loadData = async () => {
  activeFamilyId.value = getCurrentFamilyId()
  const [detail, list] = await Promise.all([
    activeFamilyId.value ? familyApi.getFamilyDetail(activeFamilyId.value) : Promise.resolve(null),
    familyApi.getMyFamilies()
  ])
  currentFamily.value = detail
  myFamilies.value = list || []
}

const copyInviteCode = () => {
  const code = currentFamily.value?.inviteCode
  if (!code) return
  uni.setClipboardData({
    data: buildInviteShareText(currentFamily.value?.familyName || '我的家族', code),
    success: () => uni.showToast({ title: '邀请链接已复制', icon: 'success' })
  })
}

const refreshInviteCode = () => {
  uni.showModal({
    title: '刷新邀请码',
    content: '刷新后旧邀请码将立即失效，确定刷新吗？',
    confirmColor: '#2D8B4E',
    success: async (res) => {
      if (!res.confirm || !activeFamilyId.value) return
      try {
        const data = await familyApi.regenerateInviteCode(activeFamilyId.value)
        if (currentFamily.value) {
          currentFamily.value.inviteCode = data.inviteCode
        }
        uni.showToast({ title: '邀请码已刷新', icon: 'success' })
      } catch (e: any) {
        uni.showToast({ title: e?.message || '刷新失败', icon: 'none' })
      }
    }
  })
}

const editFamilyName = () => {
  if (!currentFamily.value) return
  uni.showModal({
    title: '修改家族名称',
    editable: true,
    content: currentFamily.value.familyName,
    placeholderText: '请输入2-20字家族名称',
    confirmColor: '#2D8B4E',
    success: async (res) => {
      if (!res.confirm || !res.content?.trim()) return
      const newName = res.content.trim()
      try {
        await familyApi.updateFamily(activeFamilyId.value, { familyName: newName })
        currentFamily.value!.familyName = newName
        await familyStore.fetchFamilyTree()
        await loadData()
        uni.showToast({ title: '修改成功', icon: 'success' })
      } catch (e: any) {
        uni.showToast({ title: e?.message || '修改失败', icon: 'none' })
      }
    }
  })
}

const switchToFamily = async (fam: FamilyInfo) => {
  if (fam._id === activeFamilyId.value) return
  uni.showLoading({ title: '切换中...', mask: true })
  await familyStore.switchFamily(fam._id, fam.familyName)
  await loadData()
  uni.hideLoading()
  uni.showToast({ title: `已切换至「${fam.familyName}」`, icon: 'none' })
}

const handleCreateFamily = () => {
  uni.showModal({
    title: '创建新家族',
    editable: true,
    placeholderText: '请输入家族名称',
    confirmColor: '#2D8B4E',
    success: async (res) => {
      if (!res.confirm || !res.content?.trim()) return
      uni.showLoading({ title: '创建中...', mask: true })
      try {
        const data = await familyApi.createFamily({ familyName: res.content.trim() })
        await familyStore.switchFamily(data.familyId, data.familyName)
        await loadData()
        uni.hideLoading()
        uni.showToast({ title: '创建成功', icon: 'success' })
      } catch (e: any) {
        uni.hideLoading()
        uni.showToast({ title: e?.message || '创建失败', icon: 'none' })
      }
    }
  })
}

const handleJoinByCode = () => {
  uni.navigateTo({ url: '/pages/family-tree/join-family' })
}

const goFamilyExport = () => {
  uni.navigateTo({ url: '/pages/mine/family-export' })
}

onShow(() => {
  loadData()
})
</script>

<style lang="scss" scoped>
.manage-page {
  min-height: 100vh;
  background: #F8F6F2;
  padding: 24rpx;
}

.card {
  background: #FFFFFF;
  border-radius: 24rpx;
  padding: 28rpx;
  margin-bottom: 24rpx;
  box-shadow: 0 2rpx 12rpx rgba(0, 0, 0, 0.04);
}

.current-card {
  .card-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 10rpx;

    .family-name { font-size: 36rpx; font-weight: bold; color: #2C2C2C; }

    .role-badge {
      font-size: 22rpx;
      color: #2D8B4E;
      background: #E8F5EC;
      padding: 6rpx 18rpx;
      border-radius: 16rpx;
      font-weight: 600;
    }
  }

  .family-desc {
    display: block;
    font-size: 24rpx;
    color: #888;
    margin-bottom: 24rpx;
  }
}

.invite-box {
  background: #F4FAF6;
  border: 2rpx dashed #A7D7B8;
  border-radius: 18rpx;
  padding: 24rpx;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16rpx;

  .invite-left {
    .invite-label { display: block; font-size: 22rpx; color: #666; }
    .invite-code {
      display: block;
      font-size: 40rpx;
      font-weight: bold;
      color: #2D8B4E;
      letter-spacing: 6rpx;
      margin-top: 4rpx;
    }
  }

  .invite-actions {
    display: flex;
    gap: 12rpx;
  }

  .pill-btn {
    padding: 12rpx 22rpx;
    border-radius: 28rpx;
    background: #FFFFFF;
    border: 1rpx solid #DCE8DF;

    &.primary {
      background: #2D8B4E;
      border-color: #2D8B4E;
    }

    .pill-text { font-size: 24rpx; color: #FFFFFF; font-weight: 600; }
    .pill-text-dark { font-size: 24rpx; color: #2D8B4E; font-weight: 500; }
  }
}

.manage-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-top: 24rpx;
  margin-top: 24rpx;
  border-top: 1rpx solid #F0EDE8;

  .manage-label { font-size: 28rpx; color: #2C2C2C; }
  .manage-arrow { font-size: 36rpx; color: #CCC; }
}

.section-title {
  font-size: 28rpx;
  font-weight: 600;
  color: #2C2C2C;
  margin-bottom: 16rpx;
}

.empty-tip {
  font-size: 26rpx;
  color: #999;
  text-align: center;
  padding: 28rpx 0;
}

.family-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 22rpx 20rpx;
  border-radius: 16rpx;
  background: #F8F6F2;
  margin-bottom: 14rpx;

  &:last-child { margin-bottom: 0; }

  &.active {
    background: #E8F5EC;
    border: 2rpx solid #2D8B4E;
  }

  .fam-title { display: block; font-size: 30rpx; font-weight: 600; color: #2C2C2C; }
  .fam-meta { display: block; font-size: 22rpx; color: #888; margin-top: 4rpx; }

  .active-tag { font-size: 24rpx; color: #2D8B4E; font-weight: 600; }
  .switch-tag { font-size: 24rpx; color: #666; }
}

.action-buttons {
  margin-top: 28rpx;
  display: flex;
  flex-direction: column;
  gap: 20rpx;

  .big-btn {
    height: 92rpx;
    border-radius: 46rpx;
    display: flex;
    align-items: center;
    justify-content: center;

    &.primary {
      background: #2D8B4E;
      box-shadow: 0 8rpx 20rpx rgba(45, 139, 78, 0.25);
    }

    &.outline {
      background: #FFFFFF;
      border: 2rpx solid #2D8B4E;
    }

    .big-btn-text { font-size: 30rpx; color: #FFFFFF; font-weight: 600; }
    .big-btn-text-green { font-size: 30rpx; color: #2D8B4E; font-weight: 600; }
  }
}
</style>
