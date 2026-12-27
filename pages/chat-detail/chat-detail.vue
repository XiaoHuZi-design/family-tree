<template>
  <view class="chat-detail-page">
    <!-- Messages Scroll Area -->
    <scroll-view
      class="message-scroll"
      scroll-y
      :scroll-into-view="scrollToView"
      scroll-with-animation
      @tap="showMore = false"
    >
      <view v-if="loading" class="state-wrap">
        <text class="state-text">加载消息中...</text>
      </view>

      <view v-else-if="messages.length === 0" class="state-wrap">
        <text class="state-text">暂无消息，打个招呼吧 👋</text>
      </view>

      <view v-else class="message-list">
        <view
          v-for="message in messages"
          :key="message._id"
          :id="'msg-' + message._id"
          class="message-wrapper"
          :class="{ 'is-mine': isMine(message) }"
        >
          <!-- 对方消息 -->
          <template v-if="!isMine(message)">
            <image
              v-if="message.senderAvatar"
              class="avatar-img"
              :src="message.senderAvatar"
              mode="aspectFill"
            />
            <view v-else class="avatar-wrap">
              <text class="avatar-emoji">{{ (message.senderName || '?').charAt(0) }}</text>
            </view>
            <view class="message-content">
              <text v-if="chatType === 'group'" class="sender-name">{{ message.senderName || '家族成员' }}</text>
              <image
                v-if="message.type === 'image'"
                class="msg-image"
                :src="message.content"
                mode="widthFix"
                @tap="previewImg(message.content)"
              />
              <view
                v-else-if="message.type === 'location'"
                class="location-card"
                @tap="openLoc(message.content)"
              >
                <text class="loc-title">📍 {{ parseLoc(message.content).name }}</text>
                <text class="loc-addr">{{ parseLoc(message.content).address }}</text>
              </view>
              <view v-else class="bubble bubble-left">
                <text class="bubble-text">{{ message.content }}</text>
              </view>
            </view>
          </template>

          <!-- 我的消息 -->
          <template v-else>
            <view class="message-content mine-content">
              <image
                v-if="message.type === 'image'"
                class="msg-image"
                :src="message.content"
                mode="widthFix"
                @tap="previewImg(message.content)"
              />
              <view
                v-else-if="message.type === 'location'"
                class="location-card mine-loc"
                @tap="openLoc(message.content)"
              >
                <text class="loc-title">📍 {{ parseLoc(message.content).name }}</text>
                <text class="loc-addr">{{ parseLoc(message.content).address }}</text>
              </view>
              <view v-else class="bubble bubble-right">
                <text class="bubble-text">{{ message.content }}</text>
              </view>
            </view>
            <view class="avatar-wrap my-avatar">
              <text class="avatar-emoji">我</text>
            </view>
          </template>
        </view>
        <view id="msg-bottom" style="height: 24rpx;"></view>
      </view>
    </scroll-view>

    <!-- Bottom input bar -->
    <view class="input-bar-wrapper">
      <view class="input-bar">
        <input
          class="input-box"
          v-model="inputText"
          placeholder="输入消息..."
          placeholder-class="input-placeholder"
          confirm-type="send"
          @focus="showMore = false"
          @confirm="sendTextMessage"
        />
        <view v-if="!inputText.trim()" class="icon-btn" @tap="showMore = !showMore">
          <text class="icon">➕</text>
        </view>
        <view v-else class="send-btn" @tap="sendTextMessage">
          <text class="send-text">发送</text>
        </view>
      </view>

      <!-- 更多功能面板：发图片 / 发位置 -->
      <view v-if="showMore" class="more-panel">
        <view class="more-item" @tap="sendImageMessage">
          <view class="more-icon-box"><text class="more-emoji">🖼️</text></view>
          <text class="more-label">照片</text>
        </view>
        <view class="more-item" @tap="sendLocationMessage">
          <view class="more-icon-box"><text class="more-emoji">📍</text></view>
          <text class="more-label">位置</text>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { ref, computed, nextTick } from 'vue'
import { onLoad, onShow, onHide, onUnload } from '@dcloudio/uni-app'
import { useChatStore } from '@/stores/chatStore'
import { markAsRead, type Message } from '@/api/chat'
import { openMapLocation, chooseMapLocation } from '@/utils/map-helper'

const store = useChatStore()
const chatName = ref('聊天')
const chatType = ref<'private' | 'group'>('private')
const conversationId = ref('')
const inputText = ref('')
const loading = ref(true)
const sending = ref(false)
const showMore = ref(false)
const scrollToView = ref('')

let pollTimer: ReturnType<typeof setInterval> | null = null

const currentUserId = computed(() => {
  const userInfo = uni.getStorageSync('userInfo')
  return userInfo?._id || userInfo?.uid || ''
})

const messages = computed(() => store.currentMessages as Message[])

const isMine = (msg: Message) => !!currentUserId.value && msg.senderId === currentUserId.value

const scrollToBottom = () => {
  scrollToView.value = ''
  nextTick(() => {
    scrollToView.value = 'msg-bottom'
  })
}

const parseLoc = (raw: string) => {
  try {
    const obj = JSON.parse(raw)
    return {
      name: obj.name || '位置分享',
      address: obj.address || '',
      latitude: Number(obj.latitude) || 0,
      longitude: Number(obj.longitude) || 0
    }
  } catch {
    return { name: '位置分享', address: raw || '', latitude: 0, longitude: 0 }
  }
}

const openLoc = (raw: string) => {
  const loc = parseLoc(raw)
  if (!loc.latitude && !loc.longitude) {
    uni.showToast({ title: loc.address || loc.name, icon: 'none' })
    return
  }
  openMapLocation({
    latitude: loc.latitude,
    longitude: loc.longitude,
    name: loc.name,
    address: loc.address
  })
}

const previewImg = (url: string) => {
  uni.previewImage({ urls: [url], current: 0 })
}

const sendTextMessage = async () => {
  const text = inputText.value.trim()
  if (!text || sending.value) return

  sending.value = true
  inputText.value = ''

  try {
    await store.sendNewMessage(conversationId.value, 'text', text)
    scrollToBottom()
  } catch {
    uni.showToast({ title: '发送失败', icon: 'none' })
    inputText.value = text
  } finally {
    sending.value = false
  }
}

const sendImageMessage = () => {
  showMore.value = false
  uni.chooseImage({
    count: 1,
    sizeType: ['compressed'],
    sourceType: ['album', 'camera'],
    success: async (res) => {
      const filePath = Array.isArray(res.tempFilePaths) ? res.tempFilePaths[0] : res.tempFilePaths
      if (!filePath) return

      uni.showLoading({ title: '发送中...', mask: true })
      try {
        const fileID: string = await new Promise((resolve, reject) => {
          uniCloud.uploadFile({
            filePath,
            cloudPath: `chat/${Date.now()}_${Math.random().toString(36).slice(2, 10)}.jpg`,
            success: (r: any) => resolve(r.fileID),
            fail: reject
          })
        })
        let url = fileID
        if (fileID.startsWith('cloud://') && uniCloud.getTempFileURL) {
          url = await new Promise((resolve) => {
            uniCloud.getTempFileURL({
              fileList: [fileID],
              success: (r: any) => resolve(r?.fileList?.[0]?.tempFileURL || fileID),
              fail: () => resolve(fileID)
            })
          })
        }
        await store.sendNewMessage(conversationId.value, 'image', url)
        uni.hideLoading()
        scrollToBottom()
      } catch {
        uni.hideLoading()
        uni.showToast({ title: '图片发送失败', icon: 'none' })
      }
    }
  })
}

const sendLocationMessage = async () => {
  showMore.value = false
  const res = await chooseMapLocation('请输入要分享的位置名称或地址')
  if (!res) return
  const payload = JSON.stringify({
    name: res.name || '位置分享',
    address: res.address || '',
    latitude: res.latitude || 0,
    longitude: res.longitude || 0
  })
  try {
    await store.sendNewMessage(conversationId.value, 'location', payload)
    scrollToBottom()
  } catch {
    uni.showToast({ title: '位置发送失败', icon: 'none' })
  }
}

const startPolling = () => {
  stopPolling()
  if (!conversationId.value) return
  pollTimer = setInterval(async () => {
    const prevCount = messages.value.length
    await store.fetchMessages(conversationId.value)
    if (messages.value.length > prevCount) {
      scrollToBottom()
      markAsRead(conversationId.value).catch(() => {})
    }
  }, 5000)
}

const stopPolling = () => {
  if (pollTimer) {
    clearInterval(pollTimer)
    pollTimer = null
  }
}

onLoad((options: any) => {
  chatName.value = options?.name ? decodeURIComponent(options.name) : '聊天'
  chatType.value = options?.type === 'group' ? 'group' : 'private'
  conversationId.value = options?.id || ''

  uni.setNavigationBarTitle({ title: chatName.value })

  if (conversationId.value) {
    store.setCurrentChat(conversationId.value)
    loading.value = true
    store.fetchMessages(conversationId.value)
      .then(() => {
        loading.value = false
        scrollToBottom()
      })
      .catch(() => {
        loading.value = false
      })
    markAsRead(conversationId.value).catch(() => {})
    startPolling()
  } else {
    loading.value = false
  }
})

onShow(() => {
  if (conversationId.value) startPolling()
})

onHide(() => {
  stopPolling()
})

onUnload(() => {
  stopPolling()
  store.clearCurrentChat()
})
</script>

<style lang="scss" scoped>
.chat-detail-page {
  height: 100vh;
  background: #F2F2F2;
  display: flex;
  flex-direction: column;
}

.message-scroll {
  flex: 1;
  overflow: hidden;
}

.state-wrap {
  display: flex;
  justify-content: center;
  align-items: center;
  padding: 160rpx 0;

  .state-text { font-size: 28rpx; color: #999; }
}

.message-list {
  padding: 24rpx 24rpx 40rpx;
}

.message-wrapper {
  display: flex;
  margin-bottom: 28rpx;
  align-items: flex-start;

  &.is-mine {
    flex-direction: row-reverse;
  }
}

.avatar-wrap {
  width: 72rpx;
  height: 72rpx;
  border-radius: 50%;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, #667eea, #764ba2);

  &.my-avatar {
    background: linear-gradient(135deg, #2D8B4E, #4CAF50);
  }

  .avatar-emoji { font-size: 28rpx; color: #FFFFFF; font-weight: bold; }
}

.avatar-img {
  width: 72rpx;
  height: 72rpx;
  border-radius: 50%;
  flex-shrink: 0;
}

.message-content {
  max-width: 500rpx;
  margin: 0 16rpx;
  display: flex;
  flex-direction: column;
  align-items: flex-start;

  &.mine-content {
    align-items: flex-end;
  }
}

.sender-name {
  font-size: 22rpx;
  color: #888;
  margin-bottom: 6rpx;
}

.bubble {
  padding: 20rpx 24rpx;
  border-radius: 20rpx;
  word-break: break-word;
}

.bubble-left {
  background: #FFFFFF;
  border-top-left-radius: 6rpx;
  .bubble-text { font-size: 30rpx; color: #2C2C2C; line-height: 1.55; }
}

.bubble-right {
  background: #2D8B4E;
  border-top-right-radius: 6rpx;
  .bubble-text { font-size: 30rpx; color: #FFFFFF; line-height: 1.55; }
}

.msg-image {
  width: 320rpx;
  border-radius: 16rpx;
  background: #E0E0E0;
}

.location-card {
  background: #FFFFFF;
  border-radius: 16rpx;
  padding: 20rpx 24rpx;
  min-width: 340rpx;
  box-shadow: 0 2rpx 10rpx rgba(0, 0, 0, 0.06);

  &.mine-loc {
    border: 2rpx solid #2D8B4E;
  }

  .loc-title {
    display: block;
    font-size: 28rpx;
    font-weight: 600;
    color: #2C2C2C;
    margin-bottom: 6rpx;
  }

  .loc-addr {
    display: block;
    font-size: 22rpx;
    color: #888;
  }
}

.input-bar-wrapper {
  background: #FFFFFF;
  border-top: 1rpx solid #EAE6E0;
  padding-bottom: env(safe-area-inset-bottom);
  flex-shrink: 0;
}

.input-bar {
  display: flex;
  align-items: center;
  padding: 16rpx 24rpx;
  min-height: 100rpx;
}

.icon-btn {
  width: 64rpx;
  height: 64rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;

  .icon { font-size: 42rpx; }
}

.input-box {
  flex: 1;
  height: 72rpx;
  margin-right: 16rpx;
  padding: 0 24rpx;
  background: #F2F2F2;
  border-radius: 36rpx;
  font-size: 30rpx;
  color: #2C2C2C;
}

.input-placeholder { color: #999; }

.send-btn {
  width: 112rpx;
  height: 68rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #2D8B4E;
  border-radius: 34rpx;
  flex-shrink: 0;

  .send-text { font-size: 28rpx; color: #FFFFFF; font-weight: 600; }
}

.more-panel {
  display: flex;
  gap: 48rpx;
  padding: 28rpx 40rpx 36rpx;
  border-top: 1rpx solid #F0EDE8;
  background: #FAFAFA;

  .more-item {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12rpx;

    .more-icon-box {
      width: 104rpx;
      height: 104rpx;
      border-radius: 24rpx;
      background: #FFFFFF;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 2rpx 10rpx rgba(0, 0, 0, 0.05);

      .more-emoji { font-size: 46rpx; }
    }

    .more-label {
      font-size: 24rpx;
      color: #666;
    }
  }
}
</style>
