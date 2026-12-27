<template>
  <view class="publish-container">
    <view class="main-content">
      <view class="input-card">
        <textarea
          class="content-input"
          v-model="content"
          placeholder="分享家族的故事、聚会合影或美好瞬间..."
          :maxlength="500"
          auto-height
        ></textarea>
        <text class="char-count" :class="{ 'near-limit': content.length >= 450, 'at-limit': content.length >= 500 }">
          {{ content.length }}/500
        </text>
      </view>

      <view class="images-section">
        <view class="section-title">
          <text class="title-text">添加图片</text>
          <text class="title-hint">{{ images.length }}/9 张</text>
        </view>
        <view class="images-grid">
          <view class="image-item" v-for="(img, index) in images" :key="index">
            <image
              class="image-real"
              :src="img.url"
              mode="aspectFill"
              @tap="previewSelected(index)"
            />
            <view class="delete-btn" @tap.stop="deleteImage(index)">
              <text class="delete-icon">×</text>
            </view>
          </view>
          <view class="add-image-btn" v-if="images.length < 9" @tap="chooseImage">
            <text class="add-icon">+</text>
            <text class="add-text">选择照片</text>
          </view>
        </view>
      </view>

      <view class="location-section" @tap="toggleLocation">
        <view class="location-cell">
          <view class="location-left">
            <text class="location-icon">📍</text>
            <text class="location-label">所在位置</text>
          </view>
          <view class="location-right">
            <text class="location-value" v-if="location">{{ location }}</text>
            <text class="location-placeholder" v-else>点击选择</text>
            <text class="arrow-icon">›</text>
          </view>
        </view>
      </view>

      <view class="options-section">
        <view class="option-cell">
          <view class="option-left">
            <text class="option-icon">👁</text>
            <text class="option-label">可见范围</text>
          </view>
          <view class="option-right">
            <text class="option-value">仅本家族成员可见</text>
          </view>
        </view>
      </view>
    </view>

    <view class="bottom-action">
      <view class="submit-btn" :class="{ active: canPublish }" @tap="handlePublish">
        <text class="submit-text">{{ publishing ? '发布中...' : '发布动态' }}</text>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { publishMoment } from '@/api/moments'
import { chooseMapLocation } from '@/utils/map-helper'

interface ImageItem {
  url: string
}

const content = ref('')
const images = ref<ImageItem[]>([])
const location = ref('')
const publishing = ref(false)

const canPublish = computed(() =>
  (content.value.trim().length > 0 || images.value.length > 0) && !publishing.value
)

const chooseImage = () => {
  uni.chooseImage({
    count: 9 - images.value.length,
    sizeType: ['compressed'],
    sourceType: ['album', 'camera'],
    success: (res) => {
      const paths = Array.isArray(res.tempFilePaths) ? res.tempFilePaths : [res.tempFilePaths]
      for (const tempPath of paths) {
        images.value.push({ url: tempPath })
      }
    }
  })
}

const previewSelected = (index: number) => {
  uni.previewImage({
    urls: images.value.map(i => i.url),
    current: index
  })
}

const deleteImage = (index: number) => {
  images.value.splice(index, 1)
}

const toggleLocation = () => {
  if (location.value) {
    uni.showActionSheet({
      itemList: ['重新选择位置', '清除位置'],
      success: (res) => {
        if (res.tapIndex === 0) pickLocation()
        else location.value = ''
      }
    })
  } else {
    pickLocation()
  }
}

const pickLocation = async () => {
  const res = await chooseMapLocation('请输入当前所在城市或地点')
  if (res) {
    location.value = res.name || res.address || ''
  }
}

const resolveFileUrl = async (fileID: string): Promise<string> => {
  if (!fileID.startsWith('cloud://') || !uniCloud.getTempFileURL) {
    return fileID
  }
  return new Promise((resolve) => {
    uniCloud.getTempFileURL({
      fileList: [fileID],
      success: (res: any) => resolve(res?.fileList?.[0]?.tempFileURL || fileID),
      fail: () => resolve(fileID)
    })
  })
}

const uploadImages = async (): Promise<string[]> => {
  const uploadedUrls: string[] = []
  for (const img of images.value) {
    if (img.url.startsWith('http://') || img.url.startsWith('https://')) {
      uploadedUrls.push(img.url)
      continue
    }
    if (img.url.startsWith('cloud://')) {
      uploadedUrls.push(await resolveFileUrl(img.url))
      continue
    }
    const fileID: string = await new Promise((resolve, reject) => {
      uniCloud.uploadFile({
        filePath: img.url,
        cloudPath: `moments/${Date.now()}_${Math.random().toString(36).slice(2, 10)}.jpg`,
        success: (res: any) => resolve(res.fileID),
        fail: (err: any) => reject(err)
      })
    })
    uploadedUrls.push(await resolveFileUrl(fileID))
  }
  return uploadedUrls
}

const handlePublish = async () => {
  if (!canPublish.value || publishing.value) return

  publishing.value = true
  uni.showLoading({ title: '发布中...', mask: true })

  try {
    const imageUrls = await uploadImages()

    const res = await publishMoment({
      content: content.value.trim(),
      images: imageUrls,
      location: location.value || undefined
    })

    uni.hideLoading()

    if (res.code === 0) {
      uni.showToast({ title: '发布成功', icon: 'success' })
      setTimeout(() => uni.navigateBack(), 800)
    } else {
      uni.showToast({ title: res.msg || '发布失败', icon: 'none' })
    }
  } catch (error: any) {
    console.error('发布动态异常:', error)
    uni.hideLoading()
    uni.showToast({ title: error?.message || error?.errMsg || '图片上传或发布失败', icon: 'none' })
  } finally {
    publishing.value = false
  }
}
</script>

<style lang="scss" scoped>
.publish-container {
  min-height: 100vh;
  background: #F8F6F2;
}

.main-content {
  padding: 24rpx;
  padding-bottom: 180rpx;
}

.input-card {
  background: #FFFFFF;
  border-radius: 24rpx;
  padding: 32rpx 32rpx 56rpx;
  margin-bottom: 24rpx;
  box-shadow: 0 2rpx 12rpx rgba(0, 0, 0, 0.04);
  position: relative;

  .content-input {
    width: 100%;
    min-height: 220rpx;
    font-size: 30rpx;
    color: #2C2C2C;
    line-height: 1.8;
    caret-color: #2D8B4E;
  }

  .char-count {
    position: absolute;
    bottom: 20rpx;
    right: 32rpx;
    font-size: 24rpx;
    color: #999;

    &.near-limit { color: #E65100; }
    &.at-limit { color: #C0392B; font-weight: 600; }
  }
}

.images-section {
  background: #FFFFFF;
  border-radius: 24rpx;
  padding: 28rpx;
  margin-bottom: 24rpx;
  box-shadow: 0 2rpx 12rpx rgba(0, 0, 0, 0.04);
}

.section-title {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 20rpx;

  .title-text { font-size: 30rpx; font-weight: 500; color: #2C2C2C; }
  .title-hint { font-size: 24rpx; color: #999; }
}

.images-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 16rpx;
}

.image-item {
  position: relative;
  aspect-ratio: 1;

  .image-real {
    width: 100%;
    height: 100%;
    border-radius: 16rpx;
  }

  .delete-btn {
    position: absolute;
    top: -10rpx;
    right: -10rpx;
    width: 44rpx;
    height: 44rpx;
    background: #FFFFFF;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    box-shadow: 0 2rpx 8rpx rgba(0, 0, 0, 0.15);

    .delete-icon { font-size: 34rpx; font-weight: 400; color: #E74C3C; line-height: 1; }
  }
}

.add-image-btn {
  aspect-ratio: 1;
  border: 2rpx dashed #D0C8BC;
  border-radius: 16rpx;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  background: #F8F6F2;
  gap: 8rpx;

  &:active { background: #EEEBE6; }

  .add-icon { font-size: 52rpx; font-weight: 300; color: #B0A89A; line-height: 1; }
  .add-text { font-size: 24rpx; color: #B0A89A; }
}

.location-section, .options-section {
  background: #FFFFFF;
  border-radius: 24rpx;
  margin-bottom: 24rpx;
  box-shadow: 0 2rpx 12rpx rgba(0, 0, 0, 0.04);
  overflow: hidden;
}

.location-cell, .option-cell {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 30rpx 32rpx;

  &:active { background: #FAFAF8; }
}

.location-left, .option-left {
  display: flex;
  align-items: center;
  gap: 14rpx;

  .location-icon, .option-icon { font-size: 30rpx; }
  .location-label, .option-label { font-size: 28rpx; color: #2C2C2C; }
}

.location-right, .option-right {
  display: flex;
  align-items: center;
  gap: 8rpx;
  max-width: 60%;

  .location-value, .option-value {
    font-size: 26rpx;
    color: #2D8B4E;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .location-placeholder { font-size: 26rpx; color: #999; }
  .arrow-icon { font-size: 34rpx; color: #CCC; }
}

.bottom-action {
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  padding: 24rpx;
  padding-bottom: calc(24rpx + env(safe-area-inset-bottom));
  background: #FFFFFF;
  border-top: 1rpx solid #EAE6E0;
  z-index: 100;
}

.submit-btn {
  width: 100%;
  height: 96rpx;
  border-radius: 48rpx;
  background: #F0EDE8;
  display: flex;
  align-items: center;
  justify-content: center;

  &.active {
    background: #2D8B4E;
    box-shadow: 0 8rpx 24rpx rgba(45, 139, 78, 0.3);
    .submit-text { color: #FFFFFF; }
  }
}

.submit-text {
  font-size: 32rpx;
  font-weight: 600;
  color: #999;
}
</style>
