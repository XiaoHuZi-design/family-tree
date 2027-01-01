<template>
  <view class="export-page" :class="{ 'elder-mode': settingsStore.elderMode }">
    <!-- Mode Tabs -->
    <view class="tab-bar">
      <view class="tab-btn" :class="{ active: activeTab === 'poster' }" @tap="activeTab = 'poster'">
        <text class="tab-text">🖼️ 族谱长图</text>
      </view>
      <view class="tab-btn" :class="{ active: activeTab === 'text' }" @tap="activeTab = 'text'">
        <text class="tab-text">📜 文字世系</text>
      </view>
      <view class="tab-btn" :class="{ active: activeTab === 'backup' }" @tap="activeTab = 'backup'">
        <text class="tab-text">💾 数据备份</text>
      </view>
    </view>

    <!-- Tab 1: Canvas Poster -->
    <view v-show="activeTab === 'poster'" class="panel">
      <view class="card">
        <text class="card-title">一键生成《{{ familyName }}》纪念长图</text>
        <text class="card-desc">
          共 {{ summary.totalMembers }} 位成员 · {{ summary.generationCount }} 代传承，生成高清晰度古风卷轴长图，方便发家族微信群或打印留存。
        </text>

        <view class="btn-row">
          <view class="action-btn primary" @tap="renderPoster">
            <text class="action-btn-text">{{ generating ? '绘制中...' : (posterUrl ? '🔄 重新生成长图' : '✨ 生成族谱长图') }}</text>
          </view>
          <view v-if="posterUrl" class="action-btn outline" @tap="savePoster">
            <text class="action-btn-text-green">📥 保存图片</text>
          </view>
        </view>

        <view v-if="posterUrl" class="preview-wrap">
          <image class="poster-preview" :src="posterUrl" mode="widthFix" @tap="previewPoster" />
          <text class="preview-tip">👆 点击可全屏放大预览，手机长按或点上方按钮保存</text>
        </view>
      </view>

      <!-- Hidden Offscreen Canvas for Cross-Platform Rendering -->
      <canvas
        canvas-id="treePosterCanvas"
        id="treePosterCanvas"
        class="offscreen-canvas"
        :style="{ width: `${canvasW}px`, height: `${canvasH}px` }"
      />
    </view>

    <!-- Tab 2: Text Family Tree -->
    <view v-show="activeTab === 'text'" class="panel">
      <view class="card">
        <text class="card-title">纯文本世系树（适合直接粘贴发微信群）</text>
        <view class="code-box">
          <text class="code-text" selectable>{{ asciiTree }}</text>
        </view>
        <view class="action-btn primary full" @tap="copyTextTree">
          <text class="action-btn-text">📋 一键复制世系文本</text>
        </view>
      </view>
    </view>

    <!-- Tab 3: JSON Backup -->
    <view v-show="activeTab === 'backup'" class="panel">
      <view class="card">
        <text class="card-title">族谱 JSON 数据备份（防误删与长期归档）</text>
        <text class="card-desc">
          包含当前家族全部 {{ summary.totalMembers }} 位成员的姓名、辈分、血缘父节点、生卒日期、联系方式与坟位坐标，建议每季度备份一次到网盘或微信文件传输助手。
        </text>
        <view class="backup-meta">
          <text class="meta-line">家族名称：{{ familyName }}</text>
          <text class="meta-line">成员数量：{{ summary.totalMembers }} 人（{{ summary.generationCount }} 代）</text>
          <text class="meta-line">备份日期：{{ todayStr }}</text>
        </view>
        <view class="btn-col">
          <!-- #ifdef H5 -->
          <view class="action-btn primary full" @tap="downloadBackupFile">
            <text class="action-btn-text">⬇️ 下载 JSON 备份文件</text>
          </view>
          <!-- #endif -->
          <view class="action-btn outline full" @tap="copyBackupJson">
            <text class="action-btn-text-green">📋 复制完整 JSON 备份文本</text>
          </view>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { ref, computed, nextTick, getCurrentInstance } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { useFamilyStore } from '@/stores/familyStore'
import { useSettingsStore } from '@/stores/settingsStore'
import { getCurrentFamilyId } from '@/api/family'
import {
  buildPosterRows,
  buildAsciiFamilyTree,
  buildBackupJson,
  formatDateYmd
} from '@/utils/family-export'

const instance = getCurrentInstance()
const familyStore = useFamilyStore()
const settingsStore = useSettingsStore()

const activeTab = ref<'poster' | 'text' | 'backup'>('poster')
const generating = ref(false)
const posterUrl = ref('')
const canvasW = ref(750)
const canvasH = ref(1100)

const todayStr = formatDateYmd(new Date())
const familyName = computed(() => familyStore.familyName || '我的家族')
const summary = computed(() => buildPosterRows(familyStore.familyTree || []))
const asciiTree = computed(() => buildAsciiFamilyTree(familyName.value, familyStore.familyTree || []))

const drawRoundedRect = (
  ctx: any,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) => {
  const rad = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + rad, y)
  ctx.arcTo(x + w, y, x + w, y + h, rad)
  ctx.arcTo(x + w, y + h, x, y + h, rad)
  ctx.arcTo(x, y + h, x, y, rad)
  ctx.arcTo(x, y, x + w, y, rad)
  ctx.closePath()
}

const calcPosterHeight = () => {
  const { rows } = summary.value
  let h = 220 // header + padding
  rows.forEach((row) => {
    const lines = Math.max(1, Math.ceil(row.members.length / 3))
    h += 64 + lines * 116 + 24
  })
  h += 130 // footer
  return Math.max(920, Math.min(3600, h))
}

const renderPoster = async () => {
  if (generating.value) return
  if (!summary.value.totalMembers) {
    uni.showToast({ title: '家族暂无成员可生成', icon: 'none' })
    return
  }

  generating.value = true
  const W = 750
  const H = calcPosterHeight()
  canvasW.value = W
  canvasH.value = H

  await nextTick()
  await new Promise((r) => setTimeout(r, 80))

  try {
    const ctx = uni.createCanvasContext('treePosterCanvas', instance?.proxy)

    // 1. Warm rice-paper background
    ctx.setFillStyle('#FBF7EE')
    ctx.fillRect(0, 0, W, H)

    // 2. Outer & inner jade green scroll border
    drawRoundedRect(ctx, 24, 24, W - 48, H - 48, 22)
    ctx.setFillStyle('#FFFDF9')
    ctx.fill()
    ctx.setStrokeStyle('#2D8B4E')
    ctx.setLineWidth(4)
    ctx.stroke()

    drawRoundedRect(ctx, 36, 36, W - 72, H - 72, 16)
    ctx.setStrokeStyle('#CBE3D2')
    ctx.setLineWidth(1.5)
    ctx.stroke()

    // 3. Header banner
    drawRoundedRect(ctx, 56, 56, W - 112, 134, 16)
    ctx.setFillStyle('#2D8B4E')
    ctx.fill()

    ctx.setFillStyle('#FFFFFF')
    ctx.setTextAlign('center')
    ctx.setFontSize(34)
    ctx.fillText(`《${familyName.value}》世系族谱`, W / 2, 114)

    ctx.setFillStyle('#E4F5E9')
    ctx.setFontSize(20)
    ctx.fillText(
      `共 ${summary.value.totalMembers} 位成员 · ${summary.value.generationCount} 代传承 · ${todayStr}`,
      W / 2,
      158
    )

    // 4. Generation rows & member cards
    let cursorY = 220
    const cardW = 196
    const cardH = 98
    const gapX = 18
    const startX = 64

    summary.value.rows.forEach((row) => {
      // Generation badge
      drawRoundedRect(ctx, startX, cursorY, 132, 40, 20)
      ctx.setFillStyle('#E8F5EC')
      ctx.fill()
      ctx.setFillStyle('#2D8B4E')
      ctx.setTextAlign('center')
      ctx.setFontSize(22)
      ctx.fillText(row.label, startX + 66, cursorY + 28)

      // Subtle divider line
      ctx.setStrokeStyle('#E6DFD3')
      ctx.setLineWidth(1.5)
      ctx.beginPath()
      ctx.moveTo(startX + 148, cursorY + 20)
      ctx.lineTo(W - 64, cursorY + 20)
      ctx.stroke()

      cursorY += 56

      row.members.forEach((m, idx) => {
        const col = idx % 3
        const line = Math.floor(idx / 3)
        const cx = startX + col * (cardW + gapX)
        const cy = cursorY + line * (cardH + 18)

        drawRoundedRect(ctx, cx, cy, cardW, cardH, 12)
        ctx.setFillStyle(m.isDeceased ? '#F4F2EE' : '#FFFFFF')
        ctx.fill()
        ctx.setStrokeStyle(m.gender === 2 ? '#E8B8C8' : '#C8DEC9')
        ctx.setLineWidth(1.8)
        ctx.stroke()

        // Left gender accent bar
        drawRoundedRect(ctx, cx + 4, cy + 12, 6, cardH - 24, 3)
        ctx.setFillStyle(m.gender === 2 ? '#D96B8A' : (m.gender === 1 ? '#2D8B4E' : '#9AA59F'))
        ctx.fill()

        ctx.setTextAlign('left')
        ctx.setFillStyle('#222222')
        ctx.setFontSize(24)
        const displayName = m.name.length > 6 ? m.name.slice(0, 6) + '…' : m.name
        ctx.fillText(displayName, cx + 22, cy + 38)

        ctx.setFillStyle('#666666')
        ctx.setFontSize(17)
        const subLine = m.relation || (m.birthYear ? `${m.birthYear}年生` : '家族成员')
        ctx.fillText(subLine.slice(0, 9), cx + 22, cy + 66)

        if (m.parentName) {
          ctx.setFillStyle('#9A9086')
          ctx.setFontSize(15)
          ctx.fillText(`承自：${m.parentName.slice(0, 6)}`, cx + 22, cy + 88)
        }
      })

      const lines = Math.max(1, Math.ceil(row.members.length / 3))
      cursorY += lines * (cardH + 18) + 22
    })

    // 5. Footer heirloom seal
    ctx.setStrokeStyle('#DFD6C7')
    ctx.setLineWidth(1.5)
    ctx.beginPath()
    ctx.moveTo(64, H - 104)
    ctx.lineTo(W - 64, H - 104)
    ctx.stroke()

    ctx.setTextAlign('center')
    ctx.setFillStyle('#7A7066')
    ctx.setFontSize(19)
    ctx.fillText('家族树 Family Tree · 薪火相传 · 记忆永存', W / 2, H - 62)

    ctx.draw(false, () => {
      setTimeout(() => {
        uni.canvasToTempFilePath(
          {
            canvasId: 'treePosterCanvas',
            width: W,
            height: H,
            destWidth: W * 2,
            destHeight: H * 2,
            fileType: 'png',
            success: (res: any) => {
              posterUrl.value = res.tempFilePath
              generating.value = false
              uni.showToast({ title: '族谱长图已生成', icon: 'success' })
            },
            fail: (err: any) => {
              console.error('export canvas fail:', err)
              generating.value = false
              uni.showToast({ title: '生成失败，请重试', icon: 'none' })
            }
          },
          instance?.proxy
        )
      }, 150)
    })
  } catch (e) {
    console.error('renderPoster error:', e)
    generating.value = false
    uni.showToast({ title: '绘制长图出错', icon: 'none' })
  }
}

const previewPoster = () => {
  if (!posterUrl.value) return
  uni.previewImage({ urls: [posterUrl.value] })
}

const savePoster = () => {
  if (!posterUrl.value) return
  // #ifdef H5
  const a = document.createElement('a')
  a.href = posterUrl.value
  a.download = `${familyName.value}-族谱-${todayStr}.png`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  uni.showToast({ title: '已开始下载长图', icon: 'none' })
  // #endif

  // #ifndef H5
  uni.saveImageToPhotosAlbum({
    filePath: posterUrl.value,
    success: () => uni.showToast({ title: '已保存到相册', icon: 'success' }),
    fail: () => uni.showToast({ title: '请允许相册权限后重试', icon: 'none' })
  })
  // #endif
}

const copyTextTree = () => {
  uni.setClipboardData({
    data: asciiTree.value,
    success: () => uni.showToast({ title: '已复制世系文本', icon: 'success' })
  })
}

const getBackupString = () =>
  buildBackupJson(
    {
      familyId: getCurrentFamilyId(),
      familyName: familyName.value,
      inviteCode: familyStore.inviteCode
    },
    familyStore.familyTree || []
  )

const copyBackupJson = () => {
  uni.setClipboardData({
    data: getBackupString(),
    success: () => uni.showToast({ title: 'JSON 备份已复制', icon: 'success' })
  })
}

const downloadBackupFile = () => {
  // #ifdef H5
  const content = getBackupString()
  const blob = new Blob([content], { type: 'application/json;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `family-tree-backup-${todayStr}.json`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
  uni.showToast({ title: '备份文件已下载', icon: 'success' })
  // #endif
}

onShow(async () => {
  if (!familyStore.familyTree.length && getCurrentFamilyId()) {
    await familyStore.fetchFamilyTree()
  }
})
</script>

<style lang="scss" scoped>
.export-page {
  min-height: 100vh;
  background: #F8F6F2;
  padding: 24rpx 24rpx 60rpx;
}

.tab-bar {
  display: flex;
  background: #ECE7DF;
  border-radius: 36rpx;
  padding: 6rpx;
  margin-bottom: 24rpx;

  .tab-btn {
    flex: 1;
    height: 68rpx;
    border-radius: 32rpx;
    display: flex;
    align-items: center;
    justify-content: center;

    &.active {
      background: #FFFFFF;
      box-shadow: 0 2rpx 10rpx rgba(0, 0, 0, 0.08);
      .tab-text { color: #2D8B4E; font-weight: 700; }
    }
  }

  .tab-text {
    font-size: 26rpx;
    color: #666;
  }
}

.card {
  background: #FFFFFF;
  border-radius: 24rpx;
  padding: 28rpx;
  box-shadow: 0 2rpx 14rpx rgba(0, 0, 0, 0.04);
}

.card-title {
  display: block;
  font-size: 32rpx;
  font-weight: 700;
  color: #222;
  margin-bottom: 10rpx;
}

.card-desc {
  display: block;
  font-size: 25rpx;
  color: #777;
  line-height: 1.65;
  margin-bottom: 24rpx;
}

.btn-row {
  display: flex;
  gap: 16rpx;
}

.btn-col {
  display: flex;
  flex-direction: column;
  gap: 16rpx;
}

.action-btn {
  flex: 1;
  height: 88rpx;
  border-radius: 44rpx;
  display: flex;
  align-items: center;
  justify-content: center;

  &.full { flex: none; width: 100%; }

  &.primary {
    background: #2D8B4E;
    box-shadow: 0 6rpx 18rpx rgba(45, 139, 78, 0.25);
  }

  &.outline {
    background: #FFFFFF;
    border: 2rpx solid #2D8B4E;
  }

  &:active { opacity: 0.85; }
}

.action-btn-text {
  font-size: 28rpx;
  color: #FFFFFF;
  font-weight: 600;
}

.action-btn-text-green {
  font-size: 28rpx;
  color: #2D8B4E;
  font-weight: 600;
}

.preview-wrap {
  margin-top: 28rpx;
  text-align: center;
}

.poster-preview {
  width: 100%;
  border-radius: 16rpx;
  border: 2rpx solid #E5DFD5;
  box-shadow: 0 8rpx 24rpx rgba(0, 0, 0, 0.08);
}

.preview-tip {
  display: block;
  margin-top: 14rpx;
  font-size: 23rpx;
  color: #888;
}

.offscreen-canvas {
  position: fixed;
  left: -9999px;
  top: 0;
  pointer-events: none;
}

.code-box {
  background: #F6F4EF;
  border: 1rpx solid #E5DFD5;
  border-radius: 16rpx;
  padding: 24rpx;
  margin-bottom: 24rpx;
  max-height: 620rpx;
  overflow-y: auto;
}

.code-text {
  font-size: 25rpx;
  line-height: 1.75;
  color: #2C2C2C;
  white-space: pre-wrap;
  word-break: break-all;
}

.backup-meta {
  background: #F5FAF6;
  border-radius: 16rpx;
  padding: 20rpx 24rpx;
  margin-bottom: 24rpx;

  .meta-line {
    display: block;
    font-size: 25rpx;
    color: #2E5A3E;
    line-height: 1.8;
  }
}
</style>
