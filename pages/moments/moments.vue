<template>
  <view class="moments-page" :class="{ 'elder-mode': settingsStore.elderMode }">
    <view class="cover-section">
      <view class="cover-bg"></view>
      <view class="cover-content">
        <view class="cover-info">
          <text class="cover-name">{{ familyName }}</text>
          <text class="cover-sub">家族动态 · 共 {{ totalCount }} 条</text>
        </view>
        <view class="publish-btn" @tap="goPublish">
          <text class="pub-icon">✏️</text>
          <text class="pub-text">发动态</text>
        </view>
      </view>
    </view>

    <!-- Loading state -->
    <view v-if="loading && moments.length === 0" class="state-wrap">
      <view class="loading-spinner"></view>
      <text class="state-text">加载中...</text>
    </view>

    <!-- Empty state -->
    <view v-else-if="!loading && moments.length === 0" class="state-wrap">
      <text class="empty-icon">📭</text>
      <text class="empty-title">暂无动态</text>
      <text class="empty-desc">快来发布第一条家族动态吧</text>
      <view class="empty-action" @tap="goPublish">
        <text class="empty-btn">发布动态</text>
      </view>
    </view>

    <!-- Moments list -->
    <view v-else class="moments-list">
      <view v-for="item in moments" :key="item._id" class="moment-card">
        <view class="card-top">
          <image
            v-if="item.author && item.author.avatar"
            class="user-avatar-img"
            :src="item.author.avatar"
            mode="aspectFill"
          />
          <view v-else class="user-avatar-placeholder">
            <text class="user-emoji">{{ (item.author && item.author.nickname || '?').charAt(0) }}</text>
          </view>
          <view class="user-info">
            <text class="user-name">{{ (item.author && item.author.nickname) || '家族成员' }}</text>
            <text class="post-time">{{ formatTime(item.createTime) }}</text>
          </view>
          <text class="more-menu" @tap="openMomentMenu(item)">···</text>
        </view>

        <view class="card-body">
          <text v-if="item.content" class="post-text">{{ item.content }}</text>

          <view
            v-if="item.images && item.images.length > 0"
            class="img-grid"
            :class="'grid-' + Math.min(item.images.length, 3)"
          >
            <image
              v-for="(img, i) in item.images"
              :key="i"
              class="img-item-img"
              :src="img"
              mode="aspectFill"
              @tap="previewImage(item.images, i)"
            />
          </view>

          <view v-if="item.location" class="loc-tag">
            <text class="loc-icon">📍</text>
            <text class="loc-text">{{ item.location }}</text>
          </view>
        </view>

        <view class="card-bottom">
          <view class="action-btn" :class="{ liked: item.isLiked }" @tap="handleLike(item)">
            <text class="action-emoji">{{ item.isLiked ? '❤️' : '🤍' }}</text>
            <text class="action-num">{{ item.likes || 0 }}</text>
          </view>
          <view class="action-btn" @tap="goComment(item)">
            <text class="action-emoji">💬</text>
            <text class="action-num">{{ item.comments || 0 }}</text>
          </view>
        </view>

        <!-- 评论展示区 -->
        <view v-if="item.commentList && item.commentList.length > 0" class="comments-box">
          <view v-for="cmt in item.commentList" :key="cmt._id" class="comment-row">
            <text class="comment-author">{{ cmt.authorName }}：</text>
            <text class="comment-content">{{ cmt.content }}</text>
          </view>
        </view>
      </view>

      <view class="load-more-tip">
        <text class="load-more-text">{{ loadingMore ? '加载中...' : (hasMore ? '上拉加载更多' : '已经到底了') }}</text>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { onShow, onPullDownRefresh, onReachBottom } from '@dcloudio/uni-app'
import { useFamilyStore } from '@/stores/familyStore'
import { useSettingsStore } from '@/stores/settingsStore'
import {
  getMoments,
  likeMoment,
  commentMoment,
  deleteMoment,
  reportMoment,
  type Moment
} from '@/api/moments'

const familyStore = useFamilyStore()
const settingsStore = useSettingsStore()

const moments = ref<Moment[]>([])
const loading = ref(true)
const loadingMore = ref(false)
const hasMore = ref(false)
const page = ref(1)
const totalCount = ref(0)
const liking = ref(false)

const familyName = computed(() => {
  const userInfo = uni.getStorageSync('userInfo')
  return familyStore.familyName || userInfo?.familyName || '家族动态'
})

const currentUserId = computed(() => {
  const userInfo = uni.getStorageSync('userInfo')
  return userInfo?._id || userInfo?.uid || ''
})

const fetchMoments = async (reset = true) => {
  if (reset) {
    page.value = 1
    loading.value = true
  } else {
    if (!hasMore.value || loadingMore.value) return
    loadingMore.value = true
  }

  try {
    const res = await getMoments({ page: page.value, pageSize: 15 })
    if (res.code === 0) {
      if (reset) {
        moments.value = res.data.list || []
      } else {
        moments.value = [...moments.value, ...(res.data.list || [])]
      }
      totalCount.value = res.data.total ?? moments.value.length
      hasMore.value = !!res.data.hasMore
      if (hasMore.value) page.value += 1
    } else if (reset) {
      uni.showToast({ title: res.msg || '获取动态失败', icon: 'none' })
    }
  } catch {
    // 静默处理
  } finally {
    loading.value = false
    loadingMore.value = false
  }
}

const formatTime = (timeStr: string) => {
  if (!timeStr) return ''
  const date = new Date(timeStr)
  const now = new Date()
  const diff = now.getTime() - date.getTime()
  const minutes = Math.floor(diff / 60000)
  if (minutes < 1) return '刚刚'
  if (minutes < 60) return `${minutes}分钟前`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}小时前`
  const days = Math.floor(hours / 24)
  if (days < 7) return `${days}天前`
  const month = date.getMonth() + 1
  const day = date.getDate()
  if (date.getFullYear() === now.getFullYear()) {
    return `${month}月${day}日`
  }
  return `${date.getFullYear()}年${month}月${day}日`
}

const handleLike = async (item: Moment) => {
  if (liking.value) return
  liking.value = true
  try {
    const res = await likeMoment(item._id)
    if (res.code === 0) {
      item.isLiked = !item.isLiked
      item.likes = Math.max(0, item.likes + (item.isLiked ? 1 : -1))
    } else {
      uni.showToast({ title: res.msg || '操作失败', icon: 'none' })
    }
  } finally {
    liking.value = false
  }
}

const previewImage = (images: string[], index: number) => {
  uni.previewImage({ urls: images, current: index })
}

const goPublish = () => {
  uni.navigateTo({ url: '/pages/moments/moments-publish' })
}

const goComment = (item: Moment) => {
  uni.showModal({
    title: '发表评论',
    editable: true,
    placeholderText: '说点什么...',
    confirmText: '发送',
    confirmColor: '#2D8B4E',
    success: async (res) => {
      if (res.confirm && res.content?.trim()) {
        const text = res.content.trim()
        const result = await commentMoment({ momentId: item._id, content: text })
        if (result.code === 0) {
          const userInfo = uni.getStorageSync('userInfo') || {}
          item.comments += 1
          item.commentList = [
            ...(item.commentList || []),
            {
              _id: result.data?.commentId || String(Date.now()),
              authorId: currentUserId.value,
              authorName: userInfo.nickname || '我',
              content: text
            }
          ]
          uni.showToast({ title: '评论成功', icon: 'success' })
        } else {
          uni.showToast({ title: result.msg || '评论失败', icon: 'none' })
        }
      }
    }
  })
}

const openMomentMenu = (item: Moment) => {
  const isMine = item.author?._id === currentUserId.value
  const itemList = isMine ? ['删除这条动态'] : ['举报违规内容']

  uni.showActionSheet({
    itemList,
    success: async (res) => {
      if (isMine && res.tapIndex === 0) {
        uni.showModal({
          title: '删除动态',
          content: '确定要删除这条家族动态吗？',
          confirmColor: '#E74C3C',
          success: async (confirmRes) => {
            if (!confirmRes.confirm) return
            const delRes = await deleteMoment(item._id)
            if (delRes.code === 0) {
              moments.value = moments.value.filter(m => m._id !== item._id)
              totalCount.value = Math.max(0, totalCount.value - 1)
              uni.showToast({ title: '已删除', icon: 'success' })
            } else {
              uni.showToast({ title: delRes.msg || '删除失败', icon: 'none' })
            }
          }
        })
      } else if (!isMine && res.tapIndex === 0) {
        const repRes = await reportMoment(item._id, '用户主动举报违规或不适内容')
        uni.showToast({ title: repRes.msg || '已提交举报', icon: 'none' })
      }
    }
  })
}

onShow(() => {
  fetchMoments(true)
})

onPullDownRefresh(async () => {
  await fetchMoments(true)
  uni.stopPullDownRefresh()
})

onReachBottom(() => {
  fetchMoments(false)
})
</script>

<style lang="scss" scoped>
.moments-page {
  min-height: 100vh;
  background: #F8F6F2;
}

.cover-section {
  position: relative;
  height: 300rpx;

  .cover-bg {
    position: absolute;
    top: 0; left: 0; right: 0; bottom: 0;
    background: linear-gradient(135deg, #2D8B4E 0%, #1E6B3A 55%, #D4A574 100%);
  }

  .cover-content {
    position: absolute;
    bottom: 0; left: 0; right: 0;
    padding: 32rpx;
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
    background: linear-gradient(to top, rgba(0, 0, 0, 0.35), transparent);

    .cover-info {
      .cover-name {
        display: block;
        font-size: 44rpx;
        font-weight: bold;
        color: #FFFFFF;
        text-shadow: 0 4rpx 12rpx rgba(0, 0, 0, 0.2);
      }
      .cover-sub {
        display: block;
        font-size: 24rpx;
        color: rgba(255, 255, 255, 0.88);
        margin-top: 8rpx;
      }
    }

    .publish-btn {
      display: flex;
      align-items: center;
      gap: 8rpx;
      background: rgba(255, 255, 255, 0.95);
      padding: 14rpx 28rpx;
      border-radius: 32rpx;
      box-shadow: 0 4rpx 16rpx rgba(0, 0, 0, 0.12);

      &:active { transform: scale(0.95); }

      .pub-icon { font-size: 26rpx; }
      .pub-text { font-size: 26rpx; font-weight: 600; color: #2D8B4E; }
    }
  }
}

.state-wrap {
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  padding: 120rpx 0;

  .state-text { font-size: 28rpx; color: #999; margin-top: 20rpx; }
  .empty-icon { font-size: 100rpx; margin-bottom: 16rpx; }
  .empty-title { font-size: 32rpx; font-weight: 600; color: #2C2C2C; margin-bottom: 12rpx; }
  .empty-desc { font-size: 26rpx; color: #999; margin-bottom: 40rpx; }

  .empty-action {
    padding: 20rpx 48rpx;
    background: #2D8B4E;
    border-radius: 40rpx;
    .empty-btn { font-size: 28rpx; font-weight: 600; color: #FFFFFF; }
  }
}

.loading-spinner {
  width: 56rpx;
  height: 56rpx;
  border: 4rpx solid #E8E4DC;
  border-top-color: #2D8B4E;
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

.moments-list {
  padding: 20rpx 24rpx 48rpx;
}

.moment-card {
  background: #FFFFFF;
  border-radius: 24rpx;
  padding: 28rpx;
  margin-bottom: 20rpx;
  box-shadow: 0 2rpx 16rpx rgba(0, 0, 0, 0.05);
}

.card-top {
  display: flex;
  align-items: center;
  margin-bottom: 20rpx;

  .user-avatar-img {
    width: 80rpx;
    height: 80rpx;
    border-radius: 50%;
    flex-shrink: 0;
  }

  .user-avatar-placeholder {
    width: 80rpx;
    height: 80rpx;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    background: linear-gradient(135deg, #2D8B4E, #4CAF50);

    .user-emoji { font-size: 36rpx; color: #FFFFFF; font-weight: bold; }
  }

  .user-info {
    flex: 1;
    margin-left: 20rpx;

    .user-name { display: block; font-size: 30rpx; font-weight: 600; color: #2C2C2C; }
    .post-time { display: block; font-size: 22rpx; color: #999; margin-top: 4rpx; }
  }

  .more-menu {
    font-size: 34rpx;
    color: #999;
    padding: 8rpx 12rpx;
  }
}

.card-body {
  .post-text {
    font-size: 28rpx;
    color: #2C2C2C;
    line-height: 1.7;
  }

  .img-grid {
    display: grid;
    gap: 12rpx;
    margin-top: 20rpx;

    &.grid-1 { grid-template-columns: 1fr; max-width: 420rpx; }
    &.grid-2 { grid-template-columns: 1fr 1fr; }
    &.grid-3 { grid-template-columns: 1fr 1fr 1fr; }

    .img-item-img {
      aspect-ratio: 1;
      border-radius: 16rpx;
      width: 100%;
      height: 100%;
    }
  }

  .loc-tag {
    display: inline-flex;
    align-items: center;
    gap: 6rpx;
    margin-top: 16rpx;
    padding: 8rpx 16rpx;
    background: #F5F2EE;
    border-radius: 16rpx;

    .loc-icon { font-size: 22rpx; }
    .loc-text { font-size: 22rpx; color: #888; }
  }
}

.card-bottom {
  display: flex;
  gap: 48rpx;
  padding-top: 18rpx;
  margin-top: 16rpx;
  border-top: 1rpx solid #F0EDE8;

  .action-btn {
    display: flex;
    align-items: center;
    gap: 8rpx;
    padding: 8rpx 12rpx;
    border-radius: 20rpx;

    &:active { background: #F5F2EE; }

    .action-emoji { font-size: 28rpx; }
    .action-num { font-size: 24rpx; color: #888; }
  }
}

.comments-box {
  margin-top: 16rpx;
  padding: 16rpx 20rpx;
  background: #F8F6F2;
  border-radius: 14rpx;

  .comment-row {
    font-size: 25rpx;
    line-height: 1.6;
    margin-bottom: 8rpx;

    &:last-child { margin-bottom: 0; }

    .comment-author { color: #2D8B4E; font-weight: 600; }
    .comment-content { color: #333; }
  }
}

.load-more-tip {
  text-align: center;
  padding: 20rpx 0 12rpx;

  .load-more-text {
    font-size: 24rpx;
    color: #AAA;
  }
}
</style>
