<template>
  <view class="add-member-page" :class="{ 'elder-mode': settingsStore.elderMode }">
    <view class="form-section">
      <!-- 智能亲属排辈卡片 -->
      <view class="form-card kinship-card">
        <view class="card-title">
          <text class="card-title-text">✨ 亲属关系（自动算辈分并重排）</text>
        </view>

        <view class="form-item">
          <text class="form-label">姓名 *</text>
          <input class="form-input" v-model="form.name" placeholder="请输入新成员姓名" maxlength="20" />
        </view>

        <view v-if="existingMembers.length > 0" class="form-item">
          <text class="form-label">参照亲属</text>
          <picker :range="refMemberOptions" :value="refMemberIndex" @change="onRefMemberChange">
            <text class="form-picker">{{ selectedRefLabel }}</text>
          </picker>
        </view>

        <!-- 常用关系快捷点选 -->
        <view v-if="existingMembers.length > 0" class="quick-rel-block">
          <text class="quick-rel-title">
            Ta 是「{{ selectedRefMember?.name || '参照人' }}」的：
          </text>
          <view class="quick-chips">
            <view
              v-for="rel in quickRelations"
              :key="rel"
              class="rel-chip"
              :class="{ active: selectedPureRelation === rel }"
              @tap="selectRelation(rel)"
            >
              <text class="rel-chip-text">{{ rel }}</text>
            </view>
          </view>
          <picker :range="allRelationLabels" @change="onRelationPickerChange">
            <view class="more-rel-btn">
              <text class="more-rel-text">
                {{ selectedPureRelation ? `当前已选：${selectedPureRelation}（点此选更多称谓 ›）` : '更多亲属称谓（伯叔姑舅/堂表亲/太爷爷等）›' }}
              </text>
            </view>
          </picker>
        </view>

        <!-- 自动排辈结果实时预览 -->
        <view v-if="kinshipPreview" class="preview-banner">
          <text class="preview-text">{{ kinshipPreview }}</text>
        </view>

        <view class="form-item">
          <text class="form-label">性别</text>
          <picker :range="genderOptions" :value="form.gender" @change="onGenderChange">
            <text class="form-picker">{{ genderOptions[form.gender] }}</text>
          </picker>
        </view>

        <view class="form-item">
          <text class="form-label">出生日期</text>
          <picker mode="date" :value="form.birthday || '1990-01-01'" start="1880-01-01" end="2035-12-31" @change="onBirthdayChange">
            <text class="form-picker" :class="{ muted: !form.birthday }">{{ form.birthday || '选填（生日提醒与年龄）' }}</text>
          </picker>
          <text v-if="form.birthday" class="clear-date" @tap="form.birthday = ''">清除</text>
        </view>

        <view class="form-item">
          <text class="form-label">忌日追思</text>
          <picker mode="date" :value="form.deathDate || '2020-01-01'" start="1900-01-01" end="2035-12-31" @change="onDeathDateChange">
            <text class="form-picker" :class="{ muted: !form.deathDate }">{{ form.deathDate || '选填（先人追思提醒）' }}</text>
          </picker>
          <text v-if="form.deathDate" class="clear-date" @tap="form.deathDate = ''">清除</text>
        </view>

        <!-- 仅在编辑已有成员或未选择参照关系时，允许手动微调辈分/称谓 -->
        <view v-if="isEdit || !selectedPureRelation" class="form-item">
          <text class="form-label">辈分（手动）</text>
          <picker :range="manualGenOptions" :value="Math.max(0, form.generation - 1)" @change="onGenerationChange">
            <text class="form-picker">第{{ form.generation }}代</text>
          </picker>
        </view>
      </view>

      <!-- 联系方式与地址 -->
      <view class="form-card">
        <view class="card-title">
          <text class="card-title-text">联系方式与地址（选填）</text>
        </view>
        <view class="form-item">
          <text class="form-label">手机号</text>
          <input class="form-input" v-model="form.phone" placeholder="请输入手机号" type="number" maxlength="11" />
        </view>
        <view class="form-item">
          <text class="form-label">微信号</text>
          <input class="form-input" v-model="form.wechat" placeholder="请输入微信号" maxlength="30" />
        </view>
        <view class="form-item">
          <text class="form-label">家庭住址</text>
          <input class="form-input" v-model="form.homeAddress" placeholder="输入或右侧地图选点" />
          <text class="map-pick-btn" @tap="pickLocation('home')">📍选点</text>
        </view>
        <view class="form-item">
          <text class="form-label">坟位地址</text>
          <input class="form-input" v-model="form.graveAddress" placeholder="输入或右侧地图定位" />
          <text class="map-pick-btn" @tap="pickLocation('grave')">📍定位</text>
        </view>
        <view v-if="form.graveLocation" class="location-hint">
          <text class="hint-text">
            已记录坟位坐标（{{ form.graveLocation.latitude.toFixed(4) }}, {{ form.graveLocation.longitude.toFixed(4) }}），支持一键导航
          </text>
          <text class="clear-loc" @tap="form.graveLocation = null">清除</text>
        </view>
      </view>

      <!-- 备注 -->
      <view class="form-card">
        <view class="card-title">
          <text class="card-title-text">备注</text>
        </view>
        <textarea
          class="remark-input"
          v-model="form.remark"
          placeholder="添加生平、生日、忌日、注意事项等备注..."
          :maxlength="200"
          auto-height
        ></textarea>
      </view>
    </view>

    <view class="bottom-action">
      <view class="submit-btn" :class="{ active: canSubmit }" @tap="handleSubmit">
        <text class="submit-text">{{ submitting ? '保存并重排中...' : (isEdit ? '保存修改' : '添加并自动排列') }}</text>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import { useFamilyStore } from '@/stores/familyStore'
import { useSettingsStore } from '@/stores/settingsStore'
import familyApi, { getCurrentFamilyId } from '@/api/family'
import { chooseMapLocation } from '@/utils/map-helper'
import { RELATION_OPTIONS, findRelationOption } from '@/utils/kinship'

const store = useFamilyStore()
const settingsStore = useSettingsStore()
const isEdit = ref(false)
const editId = ref('')

interface SimpleMember {
  id: string
  userId: string
  name: string
  generation: number
}

const existingMembers = ref<SimpleMember[]>([])
const refMemberIndex = ref(0)
const selectedPureRelation = ref('')

const quickRelations = [
  '父亲', '母亲', '爷爷', '奶奶',
  '外公', '外婆', '配偶', '哥哥',
  '弟弟', '姐姐', '妹妹', '儿子',
  '女儿', '叔叔', '姑姑', '堂哥'
]

const allRelationLabels = RELATION_OPTIONS.map(r => `${r.group} · ${r.label}`)
const genderOptions = ['未知', '男', '女']
const manualGenOptions = Array.from({ length: 10 }, (_, i) => `第${i + 1}代`)

const form = ref({
  name: '',
  generation: 1,
  relation: '',
  gender: 0,
  birthday: '',
  deathDate: '',
  parentId: '',
  phone: '',
  wechat: '',
  homeAddress: '',
  graveAddress: '',
  graveLocation: null as { latitude: number; longitude: number } | null,
  remark: ''
})

const submitting = ref(false)

const refMemberOptions = computed(() => {
  const myUid = uni.getStorageSync('userInfo')?._id || ''
  return existingMembers.value.map(m =>
    `${m.name}${m.userId && m.userId === myUid ? '（我）' : ''} · 第${m.generation}代`
  )
})

const selectedRefMember = computed(() => existingMembers.value[refMemberIndex.value] || null)

const selectedRefLabel = computed(() =>
  refMemberOptions.value[refMemberIndex.value] || '请选择参照亲属'
)

// 实时计算并预览自动排辈结果
const kinshipPreview = computed(() => {
  const refM = selectedRefMember.value
  const rel = selectedPureRelation.value
  if (!refM || !rel) return ''
  const opt = findRelationOption(rel)
  if (!opt) return ''

  const rawGen = refM.generation + opt.offset
  if (rawGen < 1) {
    const shift = 1 - rawGen
    return `✨ 自动排辈：「${form.value.name || '新成员'}」比 ${refM.name} 高 ${Math.abs(opt.offset)} 辈，保存后全族自动重排：Ta 将排在第 1 代，${refM.name} 自动顺延到第 ${refM.generation + shift} 代`
  }
  if (opt.offset === 0) {
    return `✨ 自动排辈：与 ${refM.name} 同辈，将排列在第 ${rawGen} 代`
  }
  if (opt.offset < 0) {
    return `✨ 自动排辈：比 ${refM.name} 高 ${Math.abs(opt.offset)} 辈，将排列在第 ${rawGen} 代`
  }
  return `✨ 自动排辈：比 ${refM.name} 低 ${opt.offset} 辈，将排列在第 ${rawGen} 代`
})

const canSubmit = computed(() => form.value.name.trim().length > 0 && !submitting.value)

const selectRelation = (rel: string) => {
  selectedPureRelation.value = rel
  form.value.relation = rel
  const opt = findRelationOption(rel)
  if (opt && opt.gender && form.value.gender === 0) {
    form.value.gender = opt.gender
  }
  if (opt && selectedRefMember.value) {
    form.value.generation = Math.max(1, selectedRefMember.value.generation + opt.offset)
  }
}

const onRefMemberChange = (e: any) => {
  refMemberIndex.value = Number(e.detail.value)
  if (selectedPureRelation.value) {
    selectRelation(selectedPureRelation.value)
  }
}

const onRelationPickerChange = (e: any) => {
  const opt = RELATION_OPTIONS[Number(e.detail.value)]
  if (opt) selectRelation(opt.label)
}

const onGenerationChange = (e: any) => {
  form.value.generation = Number(e.detail.value) + 1
}

const onGenderChange = (e: any) => {
  form.value.gender = parseInt(e.detail.value, 10)
}

const onBirthdayChange = (e: any) => {
  form.value.birthday = e.detail?.value || ''
}

const onDeathDateChange = (e: any) => {
  form.value.deathDate = e.detail?.value || ''
}

const pickLocation = async (target: 'home' | 'grave') => {
  const res = await chooseMapLocation(target === 'home' ? '请输入家庭住址' : '请输入坟位地址')
  if (!res) return
  if (target === 'home') {
    form.value.homeAddress = res.address || res.name
  } else {
    form.value.graveAddress = res.address || res.name
    if (typeof res.latitude === 'number' && typeof res.longitude === 'number') {
      form.value.graveLocation = {
        latitude: res.latitude,
        longitude: res.longitude
      }
    }
  }
}

const flattenTree = (nodes: any[]): SimpleMember[] => {
  const result: SimpleMember[] = []
  for (const node of nodes) {
    if (node._id && node._id !== editId.value) {
      result.push({
        id: node._id,
        userId: node.userId || '',
        name: node.name || '',
        generation: node.generation || 1
      })
    }
    if (node.children?.length) result.push(...flattenTree(node.children))
  }
  return result
}

onLoad(async (options: any) => {
  if (options?.editId) {
    isEdit.value = true
    editId.value = options.editId
    uni.setNavigationBarTitle({ title: '编辑成员' })
  }

  if (!store.familyTree.length) {
    await store.fetchFamilyTree()
  }
  existingMembers.value = flattenTree(store.familyTree as any || [])

  // 优先选中入口传入的 refId，其次默认选中「当前登录用户自己」作为参照人
  const myUid = uni.getStorageSync('userInfo')?._id || ''
  const presetRefIdx = options?.refId
    ? existingMembers.value.findIndex(m => m.id === options.refId)
    : -1
  const myIdx = existingMembers.value.findIndex(m => m.userId && m.userId === myUid)
  refMemberIndex.value = presetRefIdx >= 0 ? presetRefIdx : (myIdx >= 0 ? myIdx : 0)

  if (isEdit.value && editId.value) {
    try {
      const data = await familyApi.getMemberDetail(editId.value)
      if (data) {
        form.value.name = data.name || ''
        form.value.generation = data.generation || 1
        form.value.relation = data.relation || ''
        form.value.gender = data.gender || 0
        form.value.birthday = data.birthday || ''
        form.value.deathDate = data.deathDate || ''
        form.value.parentId = data.parentId || ''
        form.value.phone = data.phone || ''
        form.value.wechat = data.wechat || ''
        form.value.homeAddress = data.homeAddress || ''
        form.value.graveAddress = data.graveAddress || ''
        form.value.graveLocation = data.graveLocation || null
        form.value.remark = data.remark || ''
      }
    } catch (e) {
      console.error('加载成员信息失败', e)
    }
  }
})

const handleSubmit = async () => {
  if (!canSubmit.value) return

  if (form.value.phone && !/^1[3-9]\d{9}$/.test(form.value.phone.trim())) {
    uni.showToast({ title: '手机号格式不正确', icon: 'none' })
    return
  }

  submitting.value = true
  uni.showLoading({ title: isEdit.value ? '保存中...' : '添加并排辈中...', mask: true })

  try {
    const familyId = getCurrentFamilyId()
    const useKinship = !!selectedPureRelation.value && !!selectedRefMember.value

    const memberData: any = {
      ...form.value,
      name: form.value.name.trim(),
      phone: form.value.phone.trim(),
      wechat: form.value.wechat.trim(),
      familyId: familyId || undefined
    }

    if (useKinship) {
      memberData.relativeToMemberId = selectedRefMember.value!.id
      memberData.relation = selectedPureRelation.value
    }

    if (isEdit.value && editId.value) {
      await store.updateMember(editId.value, memberData)
      uni.hideLoading()
      uni.showToast({ title: '保存成功', icon: 'success' })
    } else {
      await store.addMember(memberData)
      uni.hideLoading()
      uni.showToast({ title: '已添加并排辈', icon: 'success' })
    }
    setTimeout(() => { uni.navigateBack() }, 800)
  } catch (error: any) {
    uni.hideLoading()
    uni.showToast({
      title: error?.message || error?.errMsg || '操作失败，请重试',
      icon: 'none',
      duration: 2200
    })
  } finally {
    submitting.value = false
  }
}
</script>

<style lang="scss" scoped>
.add-member-page {
  min-height: 100vh;
  background: #F8F6F2;
  padding-bottom: 180rpx;
}

.form-section {
  padding: 24rpx;
}

.form-card {
  background: #FFFFFF;
  border-radius: 24rpx;
  padding: 28rpx;
  margin-bottom: 20rpx;
  box-shadow: 0 2rpx 12rpx rgba(0, 0, 0, 0.04);
}

.card-title {
  margin-bottom: 16rpx;
  padding-bottom: 16rpx;
  border-bottom: 1rpx solid #F0EDE8;

  .card-title-text { font-size: 30rpx; font-weight: 600; color: #2C2C2C; }
}

.form-item {
  display: flex;
  align-items: center;
  padding: 20rpx 0;
  border-bottom: 1rpx solid #F5F2EE;

  &:last-child { border-bottom: none; }

  .form-label {
    width: 160rpx;
    font-size: 28rpx;
    color: #666;
    flex-shrink: 0;
  }

  .form-input {
    flex: 1;
    min-width: 0;
    font-size: 28rpx;
    color: #2C2C2C;
  }

  picker {
    flex: 1;
    min-width: 0;
  }

  .form-picker {
    display: block;
    width: 100%;
    font-size: 28rpx;
    color: #2C2C2C;
    text-align: right;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .map-pick-btn {
    flex-shrink: 0;
    margin-left: 12rpx;
    font-size: 24rpx;
    color: #2D8B4E;
    background: #E8F5EC;
    padding: 8rpx 16rpx;
    border-radius: 16rpx;
  }
}

.quick-rel-block {
  padding: 20rpx 0;
  border-bottom: 1rpx solid #F5F2EE;

  .quick-rel-title {
    display: block;
    font-size: 26rpx;
    color: #666;
    margin-bottom: 16rpx;
  }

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
  margin: 16rpx 0;
  padding: 18rpx 22rpx;
  background: #E8F5EC;
  border-radius: 16rpx;
  border-left: 6rpx solid #2D8B4E;

  .preview-text {
    font-size: 24rpx;
    color: #1E6B3A;
    line-height: 1.6;
  }
}

.location-hint {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 12rpx;
  padding: 12rpx 16rpx;
  background: #F4FAF6;
  border-radius: 12rpx;

  .hint-text { font-size: 22rpx; color: #2D8B4E; flex: 1; }
  .clear-loc { font-size: 22rpx; color: #E74C3C; margin-left: 12rpx; flex-shrink: 0; }
}

.clear-date {
  font-size: 24rpx;
  color: #999;
  padding: 6rpx 12rpx;
  flex-shrink: 0;
}

.form-picker.muted {
  color: #999;
}

.remark-input {
  width: 100%;
  min-height: 150rpx;
  font-size: 28rpx;
  color: #2C2C2C;
  line-height: 1.7;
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
