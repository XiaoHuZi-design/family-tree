<template>
  <view class="manage-page" :class="{ 'elder-mode': settingsStore.elderMode }">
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
          <view v-if="canManage" class="pill-btn" @tap="refreshInviteCode">
            <text class="pill-text-dark">刷新</text>
          </view>
        </view>
      </view>

      <view v-if="canManage" class="manage-row" @tap="editFamilyName">
        <text class="manage-label">修改家族名称</text>
        <text class="manage-arrow">›</text>
      </view>
      <view v-if="canManage" class="manage-row" @tap="editFamilyDesc">
        <text class="manage-label">编辑家族简介 / 家训</text>
        <text class="manage-arrow">›</text>
      </view>
      <view class="manage-row" @tap="goFamilyExport">
        <text class="manage-label">🖼️ 导出族谱长图 / JSON 备份</text>
        <text class="manage-arrow">›</text>
      </view>
    </view>

    <!-- 疑似重名 / 重复录入排查 -->
    <view v-if="allMembers.length > 0" class="card">
      <view class="section-head">
        <text class="section-title">🔍 成员查重体检</text>
        <text class="health-badge" :class="{ warn: duplicateGroups.length > 0 }">
          {{ duplicateGroups.length > 0 ? `发现 ${duplicateGroups.length} 组重名` : '结构整洁' }}
        </text>
      </view>
      <view v-if="duplicateGroups.length === 0" class="clean-tip">
        <text class="clean-tip-text">✅ 当前 {{ allMembers.length }} 位家族成员中未发现重名重复录入。</text>
      </view>
      <view v-else class="dup-list">
        <view v-for="grp in duplicateGroups" :key="grp.name" class="dup-group">
          <view class="dup-group-head">
            <text class="dup-name">「{{ grp.name }}」共出现 {{ grp.items.length }} 次</text>
            <view v-if="canManage && grp.items.length >= 2" class="merge-mini-btn" @tap="mergeGroupPair(grp.items)">
              <text class="merge-mini-text">🔀 一键合并</text>
            </view>
          </view>
          <view class="dup-items">
            <view
              v-for="m in grp.items"
              :key="m._id"
              class="dup-chip"
              @tap="openMemberDetail(m._id)"
            >
              <text class="dup-chip-text">
                第{{ m.generation }}代 · {{ m.relation || '成员' }}{{ m.userId ? '（已认领）' : '' }} ›
              </text>
            </view>
          </view>
        </view>
      </view>

      <!-- 手动合并任意两位重复成员（即使名字写法不同，如“外婆”和“王桂花”） -->
      <view v-if="canManage && allMembers.length >= 2" class="manage-row" @tap="openManualMerge">
        <text class="manage-label">🔀 手动合并重复成员（跨名称也支持）</text>
        <text class="manage-arrow">›</text>
      </view>
    </view>

    <!-- 成员权限管理（已认领成员） -->
    <view v-if="claimedMembers.length > 0" class="card">
      <view class="section-head">
        <text class="section-title">👑 已入驻成员与角色（{{ claimedMembers.length }}）</text>
        <text v-if="isOwner" class="owner-hint">点成员可管权限</text>
      </view>
      <view
        v-for="m in claimedMembers"
        :key="m._id"
        class="member-role-row"
        @tap="handleManageMemberRole(m)"
      >
        <view class="mr-left">
          <text class="mr-name">{{ m.name }}</text>
          <text class="mr-sub">第{{ m.generation }}代 · {{ m.relation || '成员' }}</text>
        </view>
        <view class="mr-right">
          <text class="mr-badge" :class="m.role || 'member'">{{ roleLabel(m.role) }}</text>
          <text v-if="isOwner && m.role !== 'owner'" class="mr-arrow">›</text>
        </view>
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
import { useSettingsStore } from '@/stores/settingsStore'
import familyApi, { getCurrentFamilyId, type FamilyInfo, type FamilyMember } from '@/api/family'
import { buildInviteShareText } from '@/utils/kinship'
import { flattenFamilyTree } from '@/utils/family-insights'

const familyStore = useFamilyStore()
const settingsStore = useSettingsStore()

const currentFamily = ref<FamilyInfo | null>(null)
const myFamilies = ref<FamilyInfo[]>([])
const activeFamilyId = ref('')

const isOwner = computed(() => {
  const role = currentFamily.value?.myRole || currentFamily.value?.role
  return role === 'owner'
})

const canManage = computed(() => {
  const role = currentFamily.value?.myRole || currentFamily.value?.role
  return role === 'owner' || role === 'admin'
})

const allMembers = computed(() => flattenFamilyTree(familyStore.familyTree || []))

const claimedMembers = computed(() =>
  allMembers.value
    .filter((m) => !!m.userId || m.role === 'owner' || m.role === 'admin')
    .sort((a, b) => {
      const rank = (r?: string) => (r === 'owner' ? 0 : r === 'admin' ? 1 : 2)
      return rank(a.role) - rank(b.role)
    })
)

const duplicateGroups = computed(() => {
  const bucket: Record<string, FamilyMember[]> = {}
  for (const m of allMembers.value) {
    const key = (m.name || '').trim()
    if (!key) continue
    if (!bucket[key]) bucket[key] = []
    bucket[key].push(m)
  }
  return Object.keys(bucket)
    .filter((name) => bucket[name].length > 1)
    .map((name) => ({ name, items: bucket[name] }))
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
    familyApi.getMyFamilies(),
    activeFamilyId.value ? familyStore.fetchFamilyTree() : Promise.resolve()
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
        await loadData()
        uni.showToast({ title: '修改成功', icon: 'success' })
      } catch (e: any) {
        uni.showToast({ title: e?.message || '修改失败', icon: 'none' })
      }
    }
  })
}

const editFamilyDesc = () => {
  if (!currentFamily.value) return
  uni.showModal({
    title: '编辑家族简介 / 家训',
    editable: true,
    content: currentFamily.value.description || '',
    placeholderText: '例如：世代相传，家和万事兴',
    confirmColor: '#2D8B4E',
    success: async (res) => {
      if (!res.confirm) return
      const desc = (res.content || '').trim()
      try {
        await familyApi.updateFamily(activeFamilyId.value, { description: desc })
        currentFamily.value!.description = desc
        uni.showToast({ title: '简介已更新', icon: 'success' })
      } catch (e: any) {
        uni.showToast({ title: e?.message || '更新失败', icon: 'none' })
      }
    }
  })
}

const openMemberDetail = (id?: string) => {
  if (!id) return
  uni.navigateTo({ url: `/pages/member/member-detail?id=${id}` })
}

const executeMerge = (keep: FamilyMember, remove: FamilyMember) => {
  uni.showModal({
    title: '确认无损合并为同一人',
    content: `保留「${keep.name}」（第${keep.generation}代），并将「${remove.name}」（第${remove.generation}代）的资料与子女关系自动归并过来后移除重复卡片，确定继续？`,
    confirmText: '确认合并',
    confirmColor: '#2D8B4E',
    success: async (res) => {
      if (!res.confirm || !keep._id || !remove._id) return
      uni.showLoading({ title: '正在合并...', mask: true })
      try {
        await familyApi.mergeDuplicateMembers({
          familyId: activeFamilyId.value,
          keepMemberId: keep._id,
          removeMemberId: remove._id
        })
        await loadData()
        uni.hideLoading()
        uni.showToast({ title: '已无损合并为同一人', icon: 'success' })
      } catch (e: any) {
        uni.hideLoading()
        uni.showToast({ title: e?.message || '合并失败', icon: 'none' })
      }
    }
  })
}

const mergeGroupPair = (items: FamilyMember[]) => {
  if (items.length < 2) return
  // 优先保留已认领或族主卡片
  const sorted = [...items].sort((a, b) => {
    const score = (m: FamilyMember) => (m.role === 'owner' ? 3 : m.userId ? 2 : 1)
    return score(b) - score(a)
  })
  executeMerge(sorted[0], sorted[1])
}

const openManualMerge = () => {
  const candidates = allMembers.value.filter(m => !!m._id)
  if (candidates.length < 2) return
  const labels = candidates.map(m => `${m.name}（第${m.generation}代 · ${m.relation || '成员'}）`)
  uni.showActionSheet({
    title: '第1步：选择要「保留」的主卡片',
    itemList: labels.slice(0, 6),
    success: (res1) => {
      const keep = candidates[res1.tapIndex]
      const others = candidates.filter(m => m._id !== keep._id && m.role !== 'owner')
      if (!others.length) {
        uni.showToast({ title: '没有可合并的其他成员', icon: 'none' })
        return
      }
      uni.showActionSheet({
        title: `第2步：选择要合并到「${keep.name}」并移除的重复卡`,
        itemList: others.slice(0, 6).map(m => `${m.name}（第${m.generation}代 · ${m.relation || '成员'}）`),
        success: (res2) => {
          executeMerge(keep, others[res2.tapIndex])
        }
      })
    }
  })
}

const handleManageMemberRole = (m: FamilyMember) => {
  if (!m._id) return
  if (!isOwner.value || m.role === 'owner') {
    openMemberDetail(m._id)
    return
  }

  const isAdmin = m.role === 'admin'
  const itemList = [
    isAdmin ? '撤销管理员' : '设为管理员',
    '移交族主身份',
    '查看成员详情'
  ]

  uni.showActionSheet({
    itemList,
    success: async (res) => {
      if (res.tapIndex === 0) {
        const nextRole = isAdmin ? 'member' : 'admin'
        try {
          uni.showLoading({ title: '更新权限...', mask: true })
          await familyApi.updateMember(m._id!, { role: nextRole })
          await loadData()
          uni.hideLoading()
          uni.showToast({ title: isAdmin ? '已撤销管理员' : '已设为管理员', icon: 'success' })
        } catch (e: any) {
          uni.hideLoading()
          uni.showToast({ title: e?.message || '设置失败', icon: 'none' })
        }
      } else if (res.tapIndex === 1) {
        uni.showModal({
          title: '确认移交族主',
          content: `确定将族主身份移交给「${m.name}」吗？移交后您将变为管理员。`,
          confirmText: '确认移交',
          confirmColor: '#E74C3C',
          success: async (modalRes) => {
            if (!modalRes.confirm) return
            try {
              uni.showLoading({ title: '移交中...', mask: true })
              await familyApi.transferOwnership(activeFamilyId.value, m._id!)
              await loadData()
              uni.hideLoading()
              uni.showToast({ title: '族主移交成功', icon: 'success' })
            } catch (e: any) {
              uni.hideLoading()
              uni.showToast({ title: e?.message || '移交失败', icon: 'none' })
            }
          }
        })
      } else if (res.tapIndex === 2) {
        openMemberDetail(m._id)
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
  padding: 24rpx 24rpx 60rpx;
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

  .invite-actions { display: flex; gap: 12rpx; }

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

.section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16rpx;
}

.section-title {
  font-size: 28rpx;
  font-weight: 600;
  color: #2C2C2C;
  margin-bottom: 16rpx;
}

.section-head .section-title {
  margin-bottom: 0;
}

.health-badge {
  font-size: 22rpx;
  padding: 4rpx 16rpx;
  border-radius: 16rpx;
  background: #E8F5EC;
  color: #2D8B4E;
  font-weight: 600;

  &.warn {
    background: #FFF3E0;
    color: #D97706;
  }
}

.owner-hint {
  font-size: 22rpx;
  color: #999;
}

.clean-tip {
  background: #F7FBF8;
  border-radius: 14rpx;
  padding: 18rpx 20rpx;

  .clean-tip-text { font-size: 24rpx; color: #3D7350; }
}

.dup-list {
  display: flex;
  flex-direction: column;
  gap: 16rpx;
}

.dup-group {
  background: #FFFBF2;
  border: 1rpx solid #F3DFB8;
  border-radius: 16rpx;
  padding: 16rpx 18rpx;

  .dup-group-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12rpx;
    margin-bottom: 10rpx;
  }

  .dup-name {
    display: block;
    font-size: 26rpx;
    font-weight: 700;
    color: #9A5508;
  }

  .merge-mini-btn {
    padding: 6rpx 16rpx;
    border-radius: 20rpx;
    background: #2D8B4E;
    flex-shrink: 0;
  }

  .merge-mini-text {
    font-size: 22rpx;
    color: #FFFFFF;
    font-weight: 600;
  }

  .dup-items {
    display: flex;
    flex-wrap: wrap;
    gap: 10rpx;
  }

  .dup-chip {
    background: #FFFFFF;
    border: 1rpx solid #EED5A8;
    border-radius: 20rpx;
    padding: 8rpx 16rpx;
  }

  .dup-chip-text {
    font-size: 23rpx;
    color: #5C4320;
  }
}

.member-role-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 18rpx 0;
  border-bottom: 1rpx solid #F4F0EA;

  &:last-child { border-bottom: none; padding-bottom: 0; }

  .mr-name { display: block; font-size: 28rpx; font-weight: 600; color: #2C2C2C; }
  .mr-sub { display: block; font-size: 22rpx; color: #888; margin-top: 4rpx; }

  .mr-right {
    display: flex;
    align-items: center;
    gap: 10rpx;
  }

  .mr-badge {
    font-size: 22rpx;
    padding: 6rpx 16rpx;
    border-radius: 14rpx;
    font-weight: 600;

    &.owner { background: #FFF2DD; color: #B8650A; }
    &.admin { background: #E8F5EC; color: #2D8B4E; }
    &.member { background: #F2EFEA; color: #666; }
  }

  .mr-arrow { font-size: 32rpx; color: #CCC; }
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
