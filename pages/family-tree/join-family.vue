<template>
  <view class="join-page" :class="{ 'elder-mode': settingsStore.elderMode }">
    <!-- 第一步：输入或核对邀请码 -->
    <view class="card">
      <view class="card-title">输入家族邀请码</view>
      <view class="code-row">
        <input
          class="code-input"
          v-model="inviteCode"
          placeholder="请输入6位邀请码（如 HGRE7Z）"
          maxlength="12"
        />
        <view class="lookup-btn" @tap="lookupFamily">
          <text class="lookup-text">{{ lookingUp ? '查询中...' : '查询家族' }}</text>
        </view>
      </view>
    </view>

    <!-- 第二步：查到家族后选择「认领已有卡片」或「按关系加入」 -->
    <template v-if="preview">
      <view class="family-banner">
        <text class="banner-name">🌳 {{ preview.familyName }}</text>
        <text class="banner-sub">已有 {{ preview.memberCount }} 位家族成员</text>
      </view>

      <view v-if="preview.alreadyJoined" class="card already-card">
        <text class="already-text">您已经是「{{ preview.familyName }}」的成员啦！</text>
        <view class="primary-btn" @tap="enterFamily">
          <text class="primary-btn-text">直接进入家族树</text>
        </view>
      </view>

      <template v-else>
        <!-- 模式切换：认领已有 vs 我是新成员 -->
        <view v-if="unclaimedMembers.length > 0" class="mode-switch">
          <view class="mode-tab" :class="{ active: joinMode === 'claim' }" @tap="joinMode = 'claim'">
            <text class="mode-text">我已在族谱中（认领）</text>
          </view>
          <view class="mode-tab" :class="{ active: joinMode === 'new' }" @tap="joinMode = 'new'">
            <text class="mode-text">我是新成员（自动排辈）</text>
          </view>
        </view>

        <!-- 分支 A：认领家族树中已有成员卡片 -->
        <view v-if="joinMode === 'claim' && unclaimedMembers.length > 0" class="card">
          <view class="card-title">点击认领你的卡片（避免重复）</view>
          <text class="card-hint">如果亲友已提前把你录进族谱，点下面对应的姓名即可直接绑定账号</text>
          <view class="claim-list">
            <view
              v-for="m in unclaimedMembers"
              :key="m._id"
              class="claim-item"
              :class="{ selected: selectedClaimId === m._id }"
              @tap="selectedClaimId = m._id"
            >
              <view class="claim-left">
                <text class="claim-name">{{ m.name }}</text>
                <text class="claim-meta">第{{ m.generation }}代{{ m.relation ? ' · ' + m.relation : '' }}</text>
              </view>
              <text class="claim-check">{{ selectedClaimId === m._id ? '✓ 已选' : '选择' }}</text>
            </view>
          </view>
        </view>

        <!-- 分支 B：作为新成员按亲属关系自动排辈 -->
        <view v-else class="card">
          <view class="card-title">填写你的信息（系统自动排辈分）</view>

          <view class="form-item">
            <text class="form-label">你的姓名 *</text>
            <input class="form-input" v-model="myName" placeholder="请输入真实姓名" maxlength="20" />
          </view>

          <view class="form-item">
            <text class="form-label">认识哪位亲戚</text>
            <picker :range="refMemberOptions" :value="refIndex" @change="onRefChange">
              <text class="form-picker">{{ refMemberOptions[refIndex] || '请选择' }}</text>
            </picker>
          </view>

          <view class="rel-section">
            <text class="rel-title">我是「{{ selectedRefMember?.name || 'Ta' }}」的：</text>
            <view class="quick-chips">
              <view
                v-for="rel in quickRelations"
                :key="rel"
                class="rel-chip"
                :class="{ active: myRelation === rel }"
                @tap="selectMyRelation(rel)"
              >
                <text class="rel-chip-text">{{ rel }}</text>
              </view>
            </view>
            <picker :range="allRelationLabels" @change="onMoreRelChange">
              <view class="more-rel-btn">
                <text class="more-rel-text">
                  {{ myRelation ? `已选：我是 Ta 的${myRelation}（点此更换更多称谓 ›）` : '选择更多称谓（叔叔/姑姑/舅舅/堂表亲/爷爷等）›' }}
                </text>
              </view>
            </picker>
          </view>

          <view v-if="joinPreviewText" class="preview-banner">
            <text class="preview-text">{{ joinPreviewText }}</text>
          </view>
        </view>

        <view class="submit-wrap">
          <view class="primary-btn" :class="{ disabled: !canJoin || joining }" @tap="handleJoin">
            <text class="primary-btn-text">
              {{ joining ? '正在加入并排辈...' : (joinMode === 'claim' && unclaimedMembers.length ? '确认认领并加入家族' : '加入家族并自动排列') }}
            </text>
          </view>
        </view>
      </template>
    </template>
  </view>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import { useFamilyStore } from '@/stores/familyStore'
import { useSettingsStore } from '@/stores/settingsStore'
import familyApi, { type FamilyPreview } from '@/api/family'
import { RELATION_OPTIONS, findRelationOption } from '@/utils/kinship'

const familyStore = useFamilyStore()
const settingsStore = useSettingsStore()

const inviteCode = ref('')
const lookingUp = ref(false)
const joining = ref(false)
const preview = ref<FamilyPreview | null>(null)

const joinMode = ref<'claim' | 'new'>('new')
const selectedClaimId = ref('')

const myName = ref('')
const myGender = ref(0)
const refIndex = ref(0)
const myRelation = ref('')

const quickRelations = [
  '父亲', '母亲', '配偶', '哥哥', '弟弟', '姐姐', '妹妹',
  '儿子', '女儿', '叔叔', '伯父', '姑姑', '堂哥', '堂弟', '堂姐', '堂妹'
]
const allRelationLabels = RELATION_OPTIONS.map(r => `${r.group} · ${r.label}`)

const unclaimedMembers = computed(() =>
  (preview.value?.members || []).filter(m => !m.claimed)
)

const refMemberOptions = computed(() =>
  (preview.value?.members || []).map(m => `${m.name}（第${m.generation}代）`)
)

const selectedRefMember = computed(() =>
  (preview.value?.members || [])[refIndex.value] || null
)

const joinPreviewText = computed(() => {
  const refM = selectedRefMember.value
  if (!refM || !myRelation.value) return ''
  const opt = findRelationOption(myRelation.value)
  if (!opt) return ''
  const rawGen = refM.generation + opt.offset
  if (rawGen < 1) {
    return `✨ 你比 ${refM.name} 高 ${Math.abs(opt.offset)} 辈，加入后全族将自动重排，你将排在第 1 代！`
  }
  if (opt.offset === 0) {
    return `✨ 你与 ${refM.name} 同辈，将自动排在第 ${rawGen} 代`
  }
  return `✨ 系统将自动把你排在第 ${rawGen} 代，加入后你也可以继续补充自己家人的资料`
})

const canJoin = computed(() => {
  if (!preview.value) return false
  if (joinMode.value === 'claim' && unclaimedMembers.value.length > 0) {
    return !!selectedClaimId.value
  }
  return myName.value.trim().length > 0 && !!myRelation.value
})

const onRefChange = (e: any) => {
  refIndex.value = Number(e.detail.value)
}

const selectMyRelation = (rel: string) => {
  myRelation.value = rel
  const opt = findRelationOption(rel)
  if (opt && opt.gender) myGender.value = opt.gender
}

const onMoreRelChange = (e: any) => {
  const opt = RELATION_OPTIONS[Number(e.detail.value)]
  if (opt) selectMyRelation(opt.label)
}

const lookupFamily = async () => {
  const code = inviteCode.value.trim().toUpperCase()
  if (!code) {
    uni.showToast({ title: '请输入家族邀请码', icon: 'none' })
    return
  }
  inviteCode.value = code
  lookingUp.value = true
  try {
    const data = await familyApi.previewFamilyByCode(code)
    preview.value = data
    refIndex.value = 0
    selectedClaimId.value = ''
    // 如果有未认领卡片，默认优先展示认领页防止重复建人
    joinMode.value = data.members.some(m => !m.claimed) ? 'claim' : 'new'
  } catch (e: any) {
    preview.value = null
    uni.showToast({ title: e?.message || '邀请码无效，请核对', icon: 'none' })
  } finally {
    lookingUp.value = false
  }
}

const enterFamily = async () => {
  if (!preview.value) return
  await familyStore.switchFamily(preview.value.familyId, preview.value.familyName)
  uni.switchTab({ url: '/pages/family-tree/family-tree' })
}

const handleJoin = async () => {
  if (!canJoin.value || joining.value || !preview.value) return

  joining.value = true
  uni.showLoading({ title: '正在加入家族...', mask: true })
  try {
    const isClaim = joinMode.value === 'claim' && unclaimedMembers.value.length > 0
    const userInfo = uni.getStorageSync('userInfo') || {}

    const res = await familyApi.joinFamilyByCode(
      isClaim
        ? {
            inviteCode: inviteCode.value,
            claimMemberId: selectedClaimId.value
          }
        : {
            inviteCode: inviteCode.value,
            name: myName.value.trim(),
            gender: myGender.value,
            relativeToMemberId: selectedRefMember.value?._id || '',
            relation: myRelation.value,
            phone: userInfo.phone || ''
          }
    )

    uni.removeStorageSync('pendingInviteCode')
    await familyStore.switchFamily(res.familyId, res.familyName)
    uni.hideLoading()
    uni.showToast({ title: `已加入「${res.familyName}」`, icon: 'none' })
    setTimeout(() => {
      uni.switchTab({ url: '/pages/family-tree/family-tree' })
    }, 800)
  } catch (e: any) {
    uni.hideLoading()
    uni.showToast({ title: e?.message || '加入失败，请重试', icon: 'none' })
  } finally {
    joining.value = false
  }
}

onLoad((options: any) => {
  const userInfo = uni.getStorageSync('userInfo') || {}
  if (userInfo.nickname && !myName.value) {
    myName.value = userInfo.nickname
  }

  const incomingCode = (options?.inviteCode || uni.getStorageSync('pendingInviteCode') || '').trim().toUpperCase()
  const token = uni.getStorageSync('uni_id_token')

  // 未登录点邀请链接进来：先记住邀请码，跳转登录/注册，完成后自动带回来！
  if (!token) {
    if (incomingCode) uni.setStorageSync('pendingInviteCode', incomingCode)
    uni.reLaunch({ url: '/pages/login/login' })
    return
  }

  if (incomingCode) {
    inviteCode.value = incomingCode
    lookupFamily()
  }
})
</script>

<style lang="scss" scoped>
.join-page {
  min-height: 100vh;
  background: #F8F6F2;
  padding: 24rpx 24rpx 80rpx;
}

.card {
  background: #FFFFFF;
  border-radius: 24rpx;
  padding: 28rpx;
  margin-bottom: 20rpx;
  box-shadow: 0 2rpx 12rpx rgba(0, 0, 0, 0.04);
}

.card-title {
  font-size: 30rpx;
  font-weight: 600;
  color: #2C2C2C;
  margin-bottom: 16rpx;
}

.card-hint {
  display: block;
  font-size: 24rpx;
  color: #888;
  margin-bottom: 20rpx;
}

.code-row {
  display: flex;
  gap: 16rpx;
  align-items: center;

  .code-input {
    flex: 1;
    height: 84rpx;
    background: #F8F6F2;
    border-radius: 42rpx;
    padding: 0 28rpx;
    font-size: 28rpx;
    color: #2C2C2C;
    text-transform: uppercase;
  }

  .lookup-btn {
    flex-shrink: 0;
    height: 84rpx;
    padding: 0 32rpx;
    border-radius: 42rpx;
    background: #2D8B4E;
    display: flex;
    align-items: center;
    justify-content: center;

    .lookup-text { font-size: 26rpx; color: #FFFFFF; font-weight: 600; }
  }
}

.family-banner {
  background: linear-gradient(135deg, #2D8B4E, #4CAF50);
  border-radius: 24rpx;
  padding: 32rpx;
  margin-bottom: 20rpx;
  color: #FFFFFF;

  .banner-name { display: block; font-size: 38rpx; font-weight: bold; }
  .banner-sub { display: block; font-size: 24rpx; opacity: 0.9; margin-top: 8rpx; }
}

.already-card {
  text-align: center;
  .already-text { display: block; font-size: 28rpx; color: #2C2C2C; margin-bottom: 28rpx; }
}

.mode-switch {
  display: flex;
  background: #ECE9E2;
  border-radius: 44rpx;
  padding: 6rpx;
  margin-bottom: 20rpx;

  .mode-tab {
    flex: 1;
    height: 76rpx;
    border-radius: 38rpx;
    display: flex;
    align-items: center;
    justify-content: center;

    .mode-text { font-size: 25rpx; color: #666; }

    &.active {
      background: #FFFFFF;
      box-shadow: 0 2rpx 8rpx rgba(0, 0, 0, 0.06);
      .mode-text { color: #2D8B4E; font-weight: 600; }
    }
  }
}

.claim-list {
  display: flex;
  flex-direction: column;
  gap: 14rpx;
}

.claim-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 22rpx 24rpx;
  border-radius: 16rpx;
  background: #F8F6F2;
  border: 2rpx solid transparent;

  &.selected {
    background: #E8F5EC;
    border-color: #2D8B4E;
  }

  .claim-name { display: block; font-size: 30rpx; font-weight: 600; color: #2C2C2C; }
  .claim-meta { display: block; font-size: 22rpx; color: #888; margin-top: 4rpx; }
  .claim-check { font-size: 24rpx; color: #2D8B4E; font-weight: 600; }
}

.form-item {
  display: flex;
  align-items: center;
  padding: 20rpx 0;
  border-bottom: 1rpx solid #F5F2EE;

  .form-label { width: 180rpx; font-size: 28rpx; color: #666; flex-shrink: 0; }
  .form-input { flex: 1; min-width: 0; font-size: 28rpx; color: #2C2C2C; }
  picker { flex: 1; min-width: 0; }
  .form-picker { display: block; width: 100%; font-size: 28rpx; color: #2C2C2C; text-align: right; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
}

.rel-section {
  padding-top: 20rpx;

  .rel-title { display: block; font-size: 26rpx; color: #666; margin-bottom: 14rpx; }

  .quick-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 12rpx;
  }

  .rel-chip {
    padding: 10rpx 22rpx;
    border-radius: 28rpx;
    background: #F4F2EE;
    border: 2rpx solid transparent;

    &.active {
      background: #E8F5EC;
      border-color: #2D8B4E;
      .rel-chip-text { color: #2D8B4E; font-weight: 600; }
    }

    .rel-chip-text { font-size: 24rpx; color: #444; }
  }

  .more-rel-btn {
    margin-top: 16rpx;
    padding: 14rpx 20rpx;
    background: #FAFAF8;
    border-radius: 14rpx;
    border: 1rpx dashed #D8D2C8;

    .more-rel-text { font-size: 24rpx; color: #2D8B4E; }
  }
}

.preview-banner {
  margin-top: 20rpx;
  padding: 18rpx 22rpx;
  background: #E8F5EC;
  border-radius: 16rpx;
  border-left: 6rpx solid #2D8B4E;

  .preview-text { font-size: 24rpx; color: #1E6B3A; line-height: 1.6; }
}

.submit-wrap {
  margin-top: 24rpx;
}

.primary-btn {
  width: 100%;
  height: 94rpx;
  border-radius: 47rpx;
  background: #2D8B4E;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 8rpx 24rpx rgba(45, 139, 78, 0.3);

  &.disabled {
    background: #D8D4CC;
    box-shadow: none;
  }

  .primary-btn-text { font-size: 30rpx; color: #FFFFFF; font-weight: 600; }
}
</style>
