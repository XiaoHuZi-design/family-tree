<template>
  <view class="family-tree-page" :class="{ 'elder-mode': settingsStore.elderMode }">
    <!-- Skeleton Loading State -->
    <view v-if="storeLoading && !generationGroups.length" class="skeleton-page">
      <view class="sk-header skeleton-shimmer" />
      <view class="sk-search skeleton-shimmer" />
      <view class="sk-title skeleton-shimmer" />
      <view class="sk-grid">
        <view v-for="n in 6" :key="n" class="sk-card">
          <view class="sk-avatar skeleton-shimmer" />
          <view class="sk-lines">
            <view class="sk-line lg skeleton-shimmer" />
            <view class="sk-line sm skeleton-shimmer" />
          </view>
        </view>
      </view>
    </view>

    <!-- Empty State -->
    <view v-else-if="!storeLoading && !generationGroups.length && !searchResults.length" class="empty-wrapper">
      <text class="empty-icon">🌳</text>
      <text class="empty-title">{{ hasFamily ? '家族暂无成员' : '开启您的家族树' }}</text>
      <text class="empty-desc">
        {{ hasFamily ? '点击下方按钮添加第一位家族成员' : '创建新家族，或输入亲友分享的邀请码加入已有家族' }}
      </text>
      <template v-if="!hasFamily">
        <view class="create-family-btn" @tap="handleCreateFamily">
          <text class="create-family-text">创建新家族</text>
        </view>
        <view class="join-family-btn" @tap="handleJoinFamily">
          <text class="join-family-text">输入邀请码加入</text>
        </view>
      </template>
      <view v-else class="create-family-btn" @tap="goAddMember">
        <text class="create-family-text">+ 添加第一位成员</text>
      </view>
    </view>

    <!-- Main Content -->
    <view v-else class="page-content">
      <!-- Green Gradient Header -->
      <view class="header-card">
        <view class="header-row">
          <text class="header-title">{{ familyName }}</text>
          <view class="header-actions">
            <view class="header-pill-btn" @tap="handleShareInvite">
              <text class="header-pill-text">邀请亲友</text>
            </view>
            <view class="header-pill-btn primary" @tap="goAddMember">
              <text class="header-pill-text">+ 添加</text>
            </view>
          </view>
        </view>
        <view class="header-bottom-row">
          <text class="header-subtitle">
            {{ totalMembers }}位成员 · {{ generationCount }}代传承{{ inviteCode ? ' · 邀请码 ' + inviteCode : '' }}
          </text>
          <view class="stats-toggle-btn" @tap="showInsights = !showInsights">
            <text class="stats-toggle-text">{{ showInsights ? '收起看板 ▲' : '📊 家族看板 ▼' }}</text>
          </view>
        </view>
      </view>

      <!-- Collapsible Family Insights Dashboard -->
      <view v-if="showInsights" class="insights-card">
        <view class="insights-grid">
          <view class="ins-item">
            <text class="ins-num">{{ insights.totalMembers }}</text>
            <text class="ins-label">总成员</text>
          </view>
          <view class="ins-item">
            <text class="ins-num">{{ insights.generationCount }}世</text>
            <text class="ins-label">世代跨度</text>
          </view>
          <view class="ins-item">
            <text class="ins-num">{{ insights.maleCount }}/{{ insights.femaleCount }}</text>
            <text class="ins-label">男/女</text>
          </view>
          <view class="ins-item">
            <text class="ins-num">{{ insights.claimedCount }}</text>
            <text class="ins-label">已入驻</text>
          </view>
        </view>
        <view v-if="insights.oldestLiving || insights.youngestLiving || insights.graveCount" class="insights-chips">
          <view v-if="insights.oldestLiving" class="ins-chip" @tap="goDetail(insights.oldestLiving.id)">
            <text class="ins-chip-text">
              🌟 最年长：{{ insights.oldestLiving.name }}（{{ insights.oldestLiving.age }}岁·属{{ insights.oldestLiving.zodiac }}）
            </text>
          </view>
          <view v-if="insights.youngestLiving && insights.youngestLiving.id !== insights.oldestLiving?.id" class="ins-chip" @tap="goDetail(insights.youngestLiving.id)">
            <text class="ins-chip-text">
              🌱 最年幼：{{ insights.youngestLiving.name }}（{{ insights.youngestLiving.age }}岁·属{{ insights.youngestLiving.zodiac }}）
            </text>
          </view>
          <view v-if="insights.graveCount" class="ins-chip">
            <text class="ins-chip-text">📍 已录先人坟位：{{ insights.graveCount }} 处</text>
          </view>
        </view>
      </view>

      <!-- Upcoming Birthday / Memorial Reminder Banner -->
      <view v-if="insights.reminders.length > 0" class="reminder-box">
        <view
          v-for="rem in visibleReminders"
          :key="`${rem.type}-${rem.memberId}`"
          class="reminder-row"
          :class="rem.type"
          @tap="goDetail(rem.memberId)"
        >
          <text class="reminder-text">{{ rem.label }}</text>
          <text class="reminder-arrow">›</text>
        </view>
        <view
          v-if="insights.reminders.length > 1"
          class="reminder-more"
          @tap="expandReminders = !expandReminders"
        >
          <text class="reminder-more-text">
            {{ expandReminders ? '收起更多提醒' : `还有 ${insights.reminders.length - 1} 条近期提醒，点击展开` }}
          </text>
        </view>
      </view>

      <!-- Search Bar + View Mode Switcher -->
      <view class="search-bar">
        <view class="search-box">
          <text class="search-icon">🔍</text>
          <input
            class="search-input"
            placeholder="搜索家族成员姓名"
            placeholder-class="search-placeholder"
            :value="keyword"
            @input="onSearchInput"
            @confirm="onSearchConfirm"
            confirm-type="search"
          />
          <text v-if="keyword" class="search-clear" @tap="clearSearch">✕</text>
        </view>
        <view class="view-switcher">
          <view
            class="switch-pill"
            :class="{ active: viewMode === 'cards' }"
            @tap="setViewMode('cards')"
          >
            <text class="switch-text">📋 分辈</text>
          </view>
          <view
            class="switch-pill"
            :class="{ active: viewMode === 'tree' }"
            @tap="setViewMode('tree')"
          >
            <text class="switch-text">🌳 树图</text>
          </view>
        </view>
      </view>

      <!-- Search Results -->
      <view v-if="keyword.trim() && !searchResults.length" class="no-search-result">
        <text class="no-search-text">未找到包含“{{ keyword.trim() }}”的成员</text>
      </view>

      <view v-else-if="searchResults.length" class="generation-section">
        <view class="section-header">
          <text class="section-title">搜索结果</text>
          <text class="section-count">{{ searchResults.length }}人</text>
        </view>
        <view class="member-grid">
          <view
            v-for="member in searchResults"
            :key="member._id"
            class="member-card"
            @tap="goDetail(member._id)"
          >
            <view class="card-avatar" :style="{ background: getGradient(member.generation) }">
              <text class="avatar-emoji">{{ getEmoji(member.relation, member.gender) }}</text>
            </view>
            <view class="card-text-wrap">
              <text class="card-name">{{ member.name }}</text>
              <text class="card-relation">{{ member.relation || '成员' }}</text>
              <text class="locate-link" @tap.stop="locateInTree(member._id)">🌳 树图定位</text>
            </view>
          </view>
        </view>
      </view>

      <!-- Visual Lineage Tree Mode -->
      <view v-else-if="viewMode === 'tree'" class="tree-mode-wrap">
        <FamilyTreeCanvas
          :tree-data="familyStore.familyTree"
          :current-user-id="currentUserId"
          :highlight-member-id="highlightMemberId"
          @node-detail="onCanvasNodeDetail"
        />
      </view>

      <!-- Generation Groups -->
      <template v-else>
        <view
          v-for="group in generationGroups"
          :key="group.generation"
          class="generation-section"
        >
          <view class="section-header">
            <text class="section-title">{{ group.label }}</text>
            <text class="section-count">{{ group.members.length }}人</text>
          </view>
          <view class="member-grid">
            <view
              v-for="member in group.members"
              :key="member._id"
              class="member-card"
              @tap="goDetail(member._id)"
            >
              <view class="card-avatar" :style="{ background: getGradient(group.generation) }">
                <text class="avatar-emoji">{{ getEmoji(member.relation, member.gender) }}</text>
              </view>
              <view class="card-text-wrap">
                <view class="card-name-row">
                  <text class="card-name">{{ member.name }}</text>
                  <text v-if="member.userId && member.userId === currentUserId" class="self-tag">我</text>
                </view>
                <text class="card-relation">{{ member.relation || '成员' }}</text>
              </view>
            </view>
          </view>
        </view>
      </template>
    </view>
  </view>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { onLoad, onShow, onPullDownRefresh, onShareAppMessage } from '@dcloudio/uni-app'
import { useFamilyStore } from '@/stores/familyStore'
import { useSettingsStore } from '@/stores/settingsStore'
import familyApi, { getCurrentFamilyId, type FamilyMember } from '@/api/family'
import { getRelativeGenerationLabel, buildInviteShareText } from '@/utils/kinship'
import { computeFamilyInsights } from '@/utils/family-insights'
import FamilyTreeCanvas from '@/components/FamilyTreeCanvas/FamilyTreeCanvas.vue'

interface GenerationGroup {
  generation: number
  label: string
  members: FamilyMember[]
}

const familyStore = useFamilyStore()
const settingsStore = useSettingsStore()

const keyword = ref('')
const searchResults = ref<FamilyMember[]>([])
const hasFamily = ref(false)
const viewMode = ref<'cards' | 'tree'>(
  uni.getStorageSync('treeViewMode') === 'tree' ? 'tree' : 'cards'
)
const highlightMemberId = ref('')
const showInsights = ref(false)
const expandReminders = ref(false)

const insights = computed(() => computeFamilyInsights(familyStore.familyTree || []))
const visibleReminders = computed(() =>
  expandReminders.value ? insights.value.reminders : insights.value.reminders.slice(0, 1)
)

const setViewMode = (mode: 'cards' | 'tree') => {
  viewMode.value = mode
  uni.setStorageSync('treeViewMode', mode)
}

const locateInTree = (memberId?: string) => {
  if (!memberId) return
  keyword.value = ''
  searchResults.value = []
  familyStore.clearSearch()
  highlightMemberId.value = memberId
  setViewMode('tree')
}

const onCanvasNodeDetail = (member: FamilyMember) => {
  if (member?._id) goDetail(member._id)
}

const storeLoading = computed(() => familyStore.loading)
const familyName = computed(() => familyStore.familyName || '我的家族')
const inviteCode = computed(() => familyStore.inviteCode || '')
const currentUserId = computed(() => {
  const u = uni.getStorageSync('userInfo')
  return u?._id || u?.uid || ''
})

const generationGroups = computed<GenerationGroup[]>(() => {
  const tree = familyStore.familyTree
  if (!tree || !tree.length) return []

  const grouped: Record<number, FamilyMember[]> = {}
  let myGen: number | null = null

  const collectMembers = (nodes: FamilyMember[]) => {
    for (const node of nodes) {
      const gen = node.generation || 1
      if (!grouped[gen]) grouped[gen] = []
      grouped[gen].push(node)
      if (node.userId && node.userId === currentUserId.value) {
        myGen = gen
      }
      if (node.children && node.children.length) {
        collectMembers(node.children)
      }
    }
  }
  collectMembers(tree)

  return Object.keys(grouped)
    .map(Number)
    .sort((a, b) => a - b)
    .map((gen) => ({
      generation: gen,
      label: getRelativeGenerationLabel(gen, myGen),
      members: grouped[gen]
    }))
})

const totalMembers = computed(() =>
  generationGroups.value.reduce((sum, g) => sum + g.members.length, 0)
)

const generationCount = computed(() => generationGroups.value.length)

const generationGradients: Record<number, string> = {
  1: 'linear-gradient(135deg, #667eea, #764ba2)',
  2: 'linear-gradient(135deg, #4facfe, #00f2fe)',
  3: 'linear-gradient(135deg, #2D8B4E, #4CAF50)',
  4: 'linear-gradient(135deg, #43e97b, #38f9d7)'
}

const getGradient = (generation: number): string =>
  generationGradients[generation] || 'linear-gradient(135deg, #667eea, #764ba2)'

const maleOld = ['爷爷', '祖父', '外公', '伯父']
const maleMiddle = ['父亲', '叔叔', '伯伯', '舅舅', '姑父', '姨父']
const maleYoung = ['儿子', '侄子', '堂弟', '堂哥', '表弟', '表哥', '弟弟', '哥哥', '孙子', '外孙']
const femaleOld = ['奶奶', '祖母', '外婆']
const femaleMiddle = ['母亲', '婶婶', '姑姑', '阿姨', '舅妈', '伯母']
const femaleYoung = ['女儿', '侄女', '堂妹', '堂姐', '表妹', '表姐', '妹妹', '姐姐', '孙女', '外孙女']

const getEmoji = (relation?: string, gender?: number): string => {
  if (relation) {
    if (maleOld.includes(relation)) return '👴'
    if (maleMiddle.includes(relation)) return '👨'
    if (maleYoung.includes(relation)) return '👦'
    if (femaleOld.includes(relation)) return '👵'
    if (femaleMiddle.includes(relation)) return '👩'
    if (femaleYoung.includes(relation)) return '👧'
  }
  if (gender === 1) return '👨'
  if (gender === 2) return '👩'
  return '🧑'
}

let searchTimer: ReturnType<typeof setTimeout> | null = null

const onSearchInput = (e: any) => {
  keyword.value = e.detail?.value ?? e.target?.value ?? ''
  if (searchTimer) clearTimeout(searchTimer)
  if (!keyword.value.trim()) {
    searchResults.value = []
    return
  }
  searchTimer = setTimeout(() => {
    doSearch(keyword.value.trim())
  }, 350)
}

const onSearchConfirm = () => {
  if (searchTimer) clearTimeout(searchTimer)
  const q = keyword.value.trim()
  if (q) doSearch(q)
}

const doSearch = async (q: string) => {
  try {
    const results = await familyStore.searchMembers(q)
    searchResults.value = results || []
  } catch {
    searchResults.value = []
  }
}

const clearSearch = () => {
  keyword.value = ''
  searchResults.value = []
  familyStore.clearSearch()
}

const goDetail = (id?: string) => {
  if (!id) return
  uni.navigateTo({ url: `/pages/member/member-detail?id=${id}` })
}

const goAddMember = () => {
  uni.navigateTo({ url: '/pages/member/add-member' })
}

const handleShareInvite = () => {
  const code = inviteCode.value
  if (!code) {
    uni.showToast({ title: '暂无邀请码，请稍后重试', icon: 'none' })
    return
  }
  const shareText = buildInviteShareText(familyName.value, code)
  uni.showModal({
    title: `邀请加入「${familyName.value}」`,
    content: `邀请码：${code}\n\n复制后发到家族微信群，亲友点链接即可认领自己或补充家人，系统自动排辈分！`,
    confirmText: '复制链接',
    confirmColor: '#2D8B4E',
    success: (res) => {
      if (res.confirm) {
        uni.setClipboardData({
          data: shareText,
          success: () => uni.showToast({ title: '邀请链接已复制，快去发微信群吧', icon: 'none', duration: 2200 })
        })
      }
    }
  })
}

const handleCreateFamily = async () => {
  const nameRes: any = await new Promise((resolve) => {
    uni.showModal({
      title: '创建家族',
      editable: true,
      placeholderText: '请输入家族名称（如：胡氏家族）',
      content: '',
      confirmColor: '#2D8B4E',
      success: resolve
    })
  })
  if (!nameRes.confirm || !nameRes.content?.trim()) return

  const inputName = nameRes.content.trim()
  uni.showLoading({ title: '创建中...', mask: true })
  try {
    const data = await familyApi.createFamily({ familyName: inputName })
    await familyStore.switchFamily(data.familyId, data.familyName || inputName)
    hasFamily.value = true
    uni.hideLoading()
    uni.showToast({ title: '创建成功', icon: 'success' })
  } catch (error: any) {
    uni.hideLoading()
    uni.showToast({ title: error?.message || '创建失败', icon: 'none' })
  }
}

const handleJoinFamily = (presetCode = '') => {
  const url = presetCode
    ? `/pages/family-tree/join-family?inviteCode=${encodeURIComponent(presetCode)}`
    : '/pages/family-tree/join-family'
  uni.navigateTo({ url })
}

const checkFamily = () => {
  hasFamily.value = !!getCurrentFamilyId()
}

const loadAll = async () => {
  checkFamily()
  if (hasFamily.value) {
    await familyStore.fetchFamilyTree()
  }
}

onLoad((options: any) => {
  if (options?.inviteCode) {
    handleJoinFamily(options.inviteCode)
  }
})

onShow(() => {
  loadAll()
})

onPullDownRefresh(async () => {
  await loadAll()
  uni.stopPullDownRefresh()
})

onShareAppMessage(() => ({
  title: `邀请你加入「${familyName.value}」家族树`,
  path: inviteCode.value
    ? `/pages/family-tree/family-tree?inviteCode=${inviteCode.value}`
    : '/pages/family-tree/family-tree'
}))
</script>

<style lang="scss" scoped>
.family-tree-page {
  min-height: 100vh;
  background: #F8F6F2;
}

.loading-wrapper {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 80vh;
  padding: 40rpx;

  .loading-spinner {
    width: 64rpx;
    height: 64rpx;
    border: 6rpx solid #E0DDD8;
    border-top-color: #2D8B4E;
    border-radius: 50%;
    animation: spin 0.8s linear infinite;
  }

  .loading-text {
    margin-top: 24rpx;
    font-size: 28rpx;
    color: #999;
  }
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

.skeleton-page {
  padding: 24rpx;

  .sk-header {
    height: 176rpx;
    border-radius: 24rpx;
    margin-bottom: 24rpx;
  }

  .sk-search {
    height: 76rpx;
    border-radius: 38rpx;
    margin-bottom: 28rpx;
  }

  .sk-title {
    width: 180rpx;
    height: 36rpx;
    border-radius: 10rpx;
    margin-bottom: 20rpx;
  }

  .sk-grid {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
  }

  .sk-card {
    width: calc(50% - 10rpx);
    background: #FFFFFF;
    border-radius: 20rpx;
    padding: 24rpx;
    margin-bottom: 20rpx;
    display: flex;
    align-items: center;
  }

  .sk-avatar {
    width: 84rpx;
    height: 84rpx;
    border-radius: 50%;
    flex-shrink: 0;
  }

  .sk-lines {
    flex: 1;
    margin-left: 18rpx;
  }

  .sk-line {
    border-radius: 8rpx;
    &.lg { width: 78%; height: 28rpx; margin-bottom: 14rpx; }
    &.sm { width: 52%; height: 22rpx; }
  }
}

.empty-wrapper {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 80vh;
  padding: 40rpx 60rpx;
  text-align: center;

  .empty-icon {
    font-size: 96rpx;
    margin-bottom: 24rpx;
  }

  .empty-title {
    font-size: 36rpx;
    font-weight: 600;
    color: #2C2C2C;
    margin-bottom: 12rpx;
  }

  .empty-desc {
    font-size: 26rpx;
    color: #888;
    line-height: 1.6;
  }

  .create-family-btn {
    margin-top: 40rpx;
    width: 420rpx;
    height: 92rpx;
    background: #2D8B4E;
    border-radius: 46rpx;
    display: flex;
    align-items: center;
    justify-content: center;
    box-shadow: 0 8rpx 24rpx rgba(45, 139, 78, 0.3);

    &:active { opacity: 0.85; }

    .create-family-text {
      font-size: 30rpx;
      font-weight: 600;
      color: #FFFFFF;
    }
  }

  .join-family-btn {
    margin-top: 24rpx;
    width: 420rpx;
    height: 92rpx;
    background: #FFFFFF;
    border: 2rpx solid #2D8B4E;
    border-radius: 46rpx;
    display: flex;
    align-items: center;
    justify-content: center;

    &:active { opacity: 0.85; }

    .join-family-text {
      font-size: 30rpx;
      font-weight: 600;
      color: #2D8B4E;
    }
  }
}

.page-content {
  padding: 28rpx 28rpx 48rpx;
}

.view-switcher {
  display: flex;
  align-items: center;
  background: #ECE7DF;
  border-radius: 36rpx;
  padding: 6rpx;
  margin-top: 16rpx;
}

.switch-pill {
  flex: 1;
  height: 60rpx;
  border-radius: 30rpx;
  display: flex;
  align-items: center;
  justify-content: center;

  &.active {
    background: #FFFFFF;
    box-shadow: 0 2rpx 10rpx rgba(0, 0, 0, 0.08);
    .switch-text {
      color: #2D8B4E;
      font-weight: 700;
    }
  }
}

.switch-text {
  font-size: 26rpx;
  color: #666;
}

.tree-mode-wrap {
  margin: 0 -28rpx;
}

.locate-link {
  display: inline-block;
  margin-top: 6rpx;
  font-size: 22rpx;
  color: #2D8B4E;
  font-weight: 600;
}

.header-bottom-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
  margin-top: 14rpx;
}

.stats-toggle-btn {
  padding: 6rpx 16rpx;
  border-radius: 24rpx;
  background: rgba(255, 255, 255, 0.2);
  flex-shrink: 0;
}

.stats-toggle-text {
  font-size: 22rpx;
  color: #FFFFFF;
  font-weight: 600;
}

.insights-card {
  background: #FFFFFF;
  border-radius: 22rpx;
  padding: 24rpx;
  margin-bottom: 20rpx;
  box-shadow: 0 4rpx 18rpx rgba(0, 0, 0, 0.05);

  .insights-grid {
    display: flex;
    justify-content: space-between;
    gap: 12rpx;
  }

  .ins-item {
    flex: 1;
    background: #F6FBF8;
    border-radius: 16rpx;
    padding: 18rpx 8rpx;
    display: flex;
    flex-direction: column;
    align-items: center;
  }

  .ins-num {
    font-size: 32rpx;
    font-weight: 700;
    color: #2D8B4E;
  }

  .ins-label {
    font-size: 22rpx;
    color: #777;
    margin-top: 6rpx;
  }

  .insights-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 12rpx;
    margin-top: 18rpx;
    padding-top: 16rpx;
    border-top: 1rpx solid #F0EDE8;
  }

  .ins-chip {
    background: #FAF6EE;
    border-radius: 24rpx;
    padding: 8rpx 18rpx;
  }

  .ins-chip-text {
    font-size: 23rpx;
    color: #6B5229;
  }
}

.reminder-box {
  background: #FFFBF2;
  border: 1rpx solid #F3DFB8;
  border-radius: 20rpx;
  padding: 14rpx 20rpx;
  margin-bottom: 20rpx;

  .reminder-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 10rpx 0;
    gap: 12rpx;

    &.memorial,
    &.qingming {
      .reminder-text { color: #54665A; }
    }
  }

  .reminder-text {
    flex: 1;
    font-size: 25rpx;
    color: #8A540E;
    font-weight: 500;
  }

  .reminder-arrow {
    font-size: 32rpx;
    color: #C79A54;
  }

  .reminder-more {
    text-align: center;
    padding-top: 8rpx;
    border-top: 1rpx dashed #F0DFC0;
    margin-top: 4rpx;
  }

  .reminder-more-text {
    font-size: 22rpx;
    color: #A6752B;
  }
}

.header-card {
  background: linear-gradient(135deg, #2D8B4E, #4CAF50);
  padding: 36rpx 32rpx;
  border-radius: 24rpx;
  margin-bottom: 24rpx;
  box-shadow: 0 8rpx 24rpx rgba(45, 139, 78, 0.2);

  .header-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16rpx;
  }

  .header-title {
    font-size: 40rpx;
    font-weight: bold;
    color: #FFFFFF;
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .header-actions {
    display: flex;
    gap: 12rpx;
    flex-shrink: 0;
  }

  .header-pill-btn {
    padding: 10rpx 22rpx;
    background: rgba(255, 255, 255, 0.22);
    border-radius: 30rpx;

    &.primary {
      background: rgba(255, 255, 255, 0.92);
      .header-pill-text {
        color: #2D8B4E;
      }
    }

    &:active { opacity: 0.75; }

    .header-pill-text {
      font-size: 24rpx;
      color: #FFFFFF;
      font-weight: 600;
    }
  }

  .header-subtitle {
    font-size: 24rpx;
    color: rgba(255, 255, 255, 0.88);
    margin-top: 14rpx;
    display: block;
  }
}

.search-bar {
  margin-bottom: 24rpx;

  .search-box {
    display: flex;
    align-items: center;
    height: 76rpx;
    background: #FFFFFF;
    border-radius: 38rpx;
    padding: 0 24rpx;
    gap: 12rpx;
    box-shadow: 0 2rpx 12rpx rgba(0, 0, 0, 0.04);

    .search-icon { font-size: 28rpx; flex-shrink: 0; }
    .search-input { flex: 1; font-size: 28rpx; color: #2C2C2C; height: 76rpx; }
    .search-clear { font-size: 28rpx; color: #999; padding: 8rpx; flex-shrink: 0; }
  }
}

.search-placeholder { color: #999; }

.no-search-result {
  background: #FFFFFF;
  border-radius: 20rpx;
  padding: 60rpx 24rpx;
  text-align: center;

  .no-search-text {
    font-size: 26rpx;
    color: #999;
  }
}

.generation-section {
  background: #FFFFFF;
  border-radius: 20rpx;
  padding: 28rpx;
  margin-bottom: 20rpx;
  box-shadow: 0 2rpx 12rpx rgba(0, 0, 0, 0.04);

  .section-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 20rpx;

    .section-title { font-size: 30rpx; font-weight: bold; color: #2C2C2C; }
    .section-count { font-size: 24rpx; color: #999; }
  }
}

.member-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 16rpx;
}

.member-card {
  display: flex;
  align-items: center;
  width: calc(50% - 8rpx);
  background: #F8F6F2;
  padding: 18rpx 16rpx;
  border-radius: 16rpx;

  &:active { opacity: 0.75; }

  .card-avatar {
    width: 68rpx;
    height: 68rpx;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;

    .avatar-emoji { font-size: 34rpx; }
  }

  .card-text-wrap {
    margin-left: 14rpx;
    flex: 1;
    min-width: 0;
  }

  .card-name-row {
    display: flex;
    align-items: center;
    gap: 8rpx;
  }

  .card-name {
    font-size: 28rpx;
    font-weight: 600;
    color: #2C2C2C;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .self-tag {
    flex-shrink: 0;
    font-size: 18rpx;
    color: #FFFFFF;
    background: #2D8B4E;
    padding: 2rpx 10rpx;
    border-radius: 10rpx;
  }

  .card-relation {
    font-size: 22rpx;
    color: #2D8B4E;
    display: block;
    margin-top: 2rpx;
  }
}
</style>
