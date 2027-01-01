<template>
  <view class="contacts-page" :class="{ 'elder-mode': settingsStore.elderMode }">
    <view class="search-bar">
      <view class="search-box">
        <text class="search-icon">🔍</text>
        <input
          class="search-input"
          placeholder="搜索成员姓名或手机号"
          placeholder-class="placeholder"
          :value="keyword"
          @input="onSearchInput"
          confirm-type="search"
        />
        <text v-if="keyword" class="clear-icon" @tap="clearSearch">✕</text>
      </view>
    </view>

    <!-- Skeleton Loading -->
    <view v-if="loading && !allMembers.length" class="sk-list-wrap">
      <view v-for="n in 5" :key="n" class="sk-contact-card">
        <view class="sk-c-avatar skeleton-shimmer" />
        <view class="sk-c-body">
          <view class="sk-c-line lg skeleton-shimmer" />
          <view class="sk-c-line sm skeleton-shimmer" />
        </view>
      </view>
    </view>

    <!-- Empty -->
    <view v-else-if="!loading && !allMembers.length" class="state-container">
      <text class="state-emoji">📭</text>
      <text class="state-text">暂无家族成员</text>
    </view>

    <!-- Alphabet Index + Contact Cards -->
    <view v-else class="contact-body">
      <scroll-view class="contact-scroll" scroll-y :scroll-into-view="scrollTarget" scroll-with-animation>
        <view v-for="group in alphaGroups" :key="group.letter" :id="getGroupAnchorId(group.letter)">
          <view class="alpha-header">
            <text class="alpha-letter">{{ group.letter }}</text>
          </view>
          <view v-for="m in group.members" :key="m._id" class="contact-card" @tap="goDetail(m)">
            <view class="card-top">
              <view class="c-avatar" :style="{ background: getAvatarBg(m.generation) }">
                <text class="c-emoji">{{ getEmoji(m.gender) }}</text>
              </view>
              <view class="c-main">
                <view class="c-name-row">
                  <text class="c-name">{{ m.name }}</text>
                  <text v-if="m.relation" class="c-relation">{{ m.relation }}</text>
                </view>
                <view v-if="m.phone" class="c-detail-row">
                  <text class="c-icon">📱</text>
                  <text class="c-detail">{{ m.phone }}</text>
                </view>
                <view v-if="m.homeAddress" class="c-detail-row">
                  <text class="c-icon">🏠</text>
                  <text class="c-detail">{{ m.homeAddress }}</text>
                </view>
                <view v-if="m.graveAddress" class="c-detail-row">
                  <text class="c-icon">⛩️</text>
                  <text class="c-detail">{{ m.graveAddress }}</text>
                </view>
              </view>
            </view>
            <view v-if="m.phone || m.userId || m.graveLocation" class="card-actions">
              <view v-if="m.phone" class="action-btn action-call" @tap.stop="callMember(m)">
                <text class="action-icon">📞</text>
                <text class="action-label">拨打电话</text>
              </view>
              <view v-if="m.userId && m.userId !== currentUserId" class="action-btn action-msg" @tap.stop="startChat(m)">
                <text class="action-icon">💬</text>
                <text class="action-label">发消息</text>
              </view>
              <view v-if="m.graveLocation" class="action-btn action-loc" @tap.stop="openLocation(m)">
                <text class="action-icon">📍</text>
                <text class="action-label">坟位导航</text>
              </view>
            </view>
          </view>
        </view>
      </scroll-view>

      <!-- Right side alphabet -->
      <view class="alpha-index">
        <text
          v-for="letter in alphaLetters"
          :key="letter"
          class="index-letter"
          :class="{ active: currentLetter === letter }"
          @tap="scrollToLetter(letter)"
        >{{ letter }}</text>
      </view>
    </view>

    <!-- FAB -->
    <view class="fab-btn" @tap="goAddMember">
      <text class="fab-text">+</text>
    </view>
  </view>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { onShow, onPullDownRefresh } from '@dcloudio/uni-app'
import familyApi from '@/api/family'
import { useSettingsStore } from '@/stores/settingsStore'
import { getOrCreatePrivateChat } from '@/api/chat'
import { openMapLocation } from '@/utils/map-helper'

interface ContactMember {
  _id: string
  userId?: string
  name: string
  generation: number
  relation?: string
  phone?: string
  wechat?: string
  homeAddress?: string
  graveAddress?: string
  graveLocation?: { latitude: number; longitude: number } | null
  gender?: number
  pinyin: string
}

const settingsStore = useSettingsStore()
const loading = ref(false)
const keyword = ref('')
const allMembers = ref<ContactMember[]>([])
const currentLetter = ref('')
const scrollTarget = ref('')

const currentUserId = computed(() => {
  const u = uni.getStorageSync('userInfo')
  return u?._id || u?.uid || ''
})

function getPinyinFirst(name: string): string {
  if (!name) return '#'
  const first = name.charAt(0)
  if (/[A-Z]/i.test(first)) return first.toUpperCase()
  const surnameMap: Record<string, string> = {
    '赵':'Z','钱':'Q','孙':'S','李':'L','周':'Z','吴':'W','郑':'Z','王':'W',
    '冯':'F','陈':'C','褚':'C','卫':'W','蒋':'J','沈':'S','韩':'H','杨':'Y',
    '朱':'Z','秦':'Q','尤':'Y','许':'X','何':'H','吕':'L','施':'S','张':'Z',
    '孔':'K','曹':'C','严':'Y','华':'H','金':'J','魏':'W','陶':'T','姜':'J',
    '戚':'Q','谢':'X','邹':'Z','喻':'Y','柏':'B','水':'S','窦':'D','章':'Z',
    '云':'Y','苏':'S','潘':'P','葛':'G','奚':'X','范':'F','彭':'P','郎':'L',
    '鲁':'L','韦':'W','昌':'C','马':'M','苗':'M','凤':'F','花':'H','方':'F',
    '俞':'Y','任':'R','袁':'Y','柳':'L','酆':'F','鲍':'B','史':'S','唐':'T',
    '费':'F','廉':'L','岑':'C','薛':'X','雷':'L','贺':'H','倪':'N','汤':'T',
    '滕':'T','殷':'Y','罗':'L','毕':'B','郝':'H','邬':'W','安':'A','常':'C',
    '乐':'L','于':'Y','时':'S','傅':'F','皮':'P','卡':'K','齐':'Q','康':'K',
    '伍':'W','余':'Y','元':'Y','卜':'B','顾':'G','孟':'M','平':'P','黄':'H',
    '和':'H','穆':'M','萧':'X','尹':'Y','姚':'Y','邵':'S','湛':'Z','汪':'W',
    '祁':'Q','毛':'M','禹':'Y','狄':'D','米':'M','贝':'B','明':'M','臧':'Z',
    '计':'J','伏':'F','成':'C','戴':'D','谈':'T','宋':'S','茅':'M','庞':'P',
    '熊':'X','纪':'J','舒':'S','屈':'Q','项':'X','祝':'Z','董':'D','梁':'L',
    '杜':'D','阮':'R','蓝':'L','闵':'M','席':'X','季':'J','麻':'M','强':'Q',
    '贾':'J','路':'L','娄':'L','危':'W','江':'J','童':'T','颜':'Y','郭':'G',
    '梅':'M','盛':'S','林':'L','刁':'D','钟':'Z','徐':'X','丘':'Q','骆':'L',
    '高':'G','夏':'X','蔡':'C','田':'T','樊':'F','胡':'H','凌':'L','霍':'H',
    '虞':'Y','万':'W','支':'Z','柯':'K','管':'G','卢':'L','莫':'M','房':'F',
    '裘':'Q','缪':'M','干':'G','解':'X','应':'Y','宗':'Z','丁':'D','宣':'X',
    '邓':'D','郁':'Y','单':'S','杭':'H','洪':'H','包':'B','诸':'Z','左':'Z',
    '石':'S','崔':'C','吉':'J','龚':'G','程':'C','邢':'X','裴':'P','陆':'L',
    '荣':'R','翁':'W','惠':'H','甄':'Z','曲':'Q','封':'F','储':'C','靳':'J',
    '段':'D','焦':'J','侯':'H','全':'Q','班':'B','宁':'N','仇':'Q','甘':'G',
    '厉':'L','武':'W','符':'F','刘':'L','景':'J','詹':'Z','龙':'L','叶':'Y',
    '黎':'L','白':'B','蒲':'P','赖':'L','卓':'Z','屠':'T','蒙':'M','乔':'Q',
    '闻':'W','党':'D','翟':'Z','谭':'T','姬':'J','申':'S','冉':'R','牛':'N',
    '边':'B','燕':'Y','尚':'S','温':'W','庄':'Z','晏':'Y','柴':'C','阎':'Y',
    '连':'L','习':'X','艾':'A','向':'X','古':'G','易':'Y','廖':'L','耿':'G',
    '满':'M','文':'W','寇':'K','欧':'O','师':'S','巩':'G','聂':'N','冷':'L',
    '辛':'X','简':'J','饶':'R','曾':'Z','沙':'S','关':'G','查':'Z','游':'Y'
  }
  return surnameMap[first] || '#'
}

const getGroupAnchorId = (letter: string) =>
  letter === '#' ? 'alpha-other' : `alpha-${letter}`

const alphaGroups = computed(() => {
  const q = keyword.value.trim()
  const members = q
    ? allMembers.value.filter(m => m.name.includes(q) || (m.phone && m.phone.includes(q)))
    : allMembers.value

  const grouped: Record<string, ContactMember[]> = {}
  for (const m of members) {
    const letter = m.pinyin
    if (!grouped[letter]) grouped[letter] = []
    grouped[letter].push(m)
  }

  const letters = Object.keys(grouped).sort((a, b) => {
    if (a === '#') return 1
    if (b === '#') return -1
    return a.localeCompare(b)
  })

  return letters.map(letter => ({
    letter,
    members: grouped[letter].sort((a, b) => a.name.localeCompare(b.name, 'zh'))
  }))
})

const alphaLetters = computed(() => alphaGroups.value.map(g => g.letter))

const scrollToLetter = (letter: string) => {
  currentLetter.value = letter
  scrollTarget.value = getGroupAnchorId(letter)
}

const getAvatarBg = (generation: number): string => {
  const bgs: Record<number, string> = {
    1: 'linear-gradient(135deg, #667eea, #764ba2)',
    2: 'linear-gradient(135deg, #4facfe, #00f2fe)',
    3: 'linear-gradient(135deg, #2D8B4E, #4CAF50)',
    4: 'linear-gradient(135deg, #43e97b, #38f9d7)'
  }
  return bgs[generation] || bgs[1]
}

const getEmoji = (gender?: number): string => {
  if (gender === 1) return '👨'
  if (gender === 2) return '👩'
  return '🧑'
}

const goAddMember = () => {
  uni.navigateTo({ url: '/pages/member/add-member' })
}

const goDetail = (m: ContactMember) => {
  uni.navigateTo({ url: `/pages/member/member-detail?id=${m._id}` })
}

const callMember = (m: ContactMember) => {
  if (!m.phone) return
  uni.makePhoneCall({
    phoneNumber: m.phone,
    fail: () => {
      uni.setClipboardData({
        data: m.phone!,
        success: () => uni.showToast({ title: '已复制手机号', icon: 'none' })
      })
    }
  })
}

const startChat = async (m: ContactMember) => {
  if (!m.userId) return
  uni.showLoading({ title: '打开聊天...', mask: true })
  try {
    const res = await getOrCreatePrivateChat(m.userId)
    uni.hideLoading()
    if (res.code === 0 && res.data?.conversationId) {
      uni.navigateTo({
        url: `/pages/chat-detail/chat-detail?id=${res.data.conversationId}&name=${encodeURIComponent(m.name)}&type=private`
      })
    } else {
      uni.showToast({ title: res.msg || '无法发起聊天', icon: 'none' })
    }
  } catch {
    uni.hideLoading()
    uni.showToast({ title: '发起聊天失败', icon: 'none' })
  }
}

const openLocation = (m: ContactMember) => {
  if (!m.graveLocation) return
  openMapLocation({
    latitude: m.graveLocation.latitude,
    longitude: m.graveLocation.longitude,
    name: m.graveAddress || `${m.name}的坟位`,
    address: m.graveAddress || ''
  })
}

const onSearchInput = (e: any) => {
  keyword.value = e.detail.value || ''
}

const clearSearch = () => {
  keyword.value = ''
}

const loadData = async () => {
  loading.value = true
  try {
    const data = await familyApi.getContactsByGeneration()
    allMembers.value = (data || []).map((m: any) => ({
      _id: m._id || '',
      userId: m.userId || '',
      name: m.name || '',
      generation: m.generation || 1,
      relation: m.relation || '',
      phone: m.phone || '',
      wechat: m.wechat || '',
      homeAddress: m.homeAddress || '',
      graveAddress: m.graveAddress || '',
      graveLocation: m.graveLocation || null,
      gender: m.gender || 0,
      pinyin: getPinyinFirst(m.name || '')
    }))
  } catch (e) {
    console.error('加载通讯录失败', e)
  } finally {
    loading.value = false
  }
}

onShow(() => {
  loadData()
})

onPullDownRefresh(async () => {
  await loadData()
  uni.stopPullDownRefresh()
})
</script>

<style lang="scss" scoped>
.contacts-page {
  min-height: 100vh;
  background: #F8F6F2;
}

.search-bar {
  padding: 20rpx 24rpx;
  background: #FFFFFF;
  border-bottom: 1rpx solid #EAE6E0;
  position: sticky;
  top: 0;
  z-index: 10;

  .search-box {
    display: flex;
    align-items: center;
    height: 72rpx;
    background: #F0EDE8;
    border-radius: 36rpx;
    padding: 0 24rpx;
    gap: 12rpx;

    .search-icon { font-size: 28rpx; }
    .search-input { flex: 1; font-size: 28rpx; color: #2C2C2C; }
    .clear-icon { font-size: 24rpx; color: #999; padding: 8rpx; }
  }
}

.placeholder { color: #999; }

.state-container {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding-top: 200rpx;

  .state-emoji { font-size: 80rpx; margin-bottom: 24rpx; }
  .state-text { font-size: 28rpx; color: #999; }
}

.sk-list-wrap {
  padding: 20rpx 24rpx;

  .sk-contact-card {
    background: #FFFFFF;
    border-radius: 20rpx;
    padding: 26rpx 24rpx;
    margin-bottom: 18rpx;
    display: flex;
    align-items: center;
  }

  .sk-c-avatar {
    width: 88rpx;
    height: 88rpx;
    border-radius: 50%;
    flex-shrink: 0;
  }

  .sk-c-body {
    flex: 1;
    margin-left: 20rpx;
  }

  .sk-c-line {
    border-radius: 8rpx;
    &.lg { width: 42%; height: 30rpx; margin-bottom: 14rpx; }
    &.sm { width: 68%; height: 22rpx; }
  }
}

.contact-body {
  display: flex;
  height: calc(100vh - 112rpx);
}

.contact-scroll {
  flex: 1;
  padding: 16rpx 24rpx 180rpx;
}

.alpha-header {
  padding: 16rpx 0 8rpx;

  .alpha-letter {
    font-size: 26rpx;
    font-weight: 700;
    color: #2D8B4E;
  }
}

.contact-card {
  background: #FFFFFF;
  border-radius: 20rpx;
  padding: 24rpx;
  margin-bottom: 16rpx;
  box-shadow: 0 2rpx 12rpx rgba(0, 0, 0, 0.04);

  &:active { opacity: 0.95; }

  .card-top { display: flex; }

  .c-avatar {
    width: 80rpx;
    height: 80rpx;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;

    .c-emoji { font-size: 40rpx; }
  }

  .c-main {
    flex: 1;
    margin-left: 20rpx;
    overflow: hidden;
  }

  .c-name-row {
    display: flex;
    align-items: center;
    gap: 12rpx;
    margin-bottom: 8rpx;

    .c-name { font-size: 32rpx; font-weight: 600; color: #2C2C2C; }

    .c-relation {
      font-size: 22rpx;
      color: #FFFFFF;
      background: #2D8B4E;
      padding: 4rpx 14rpx;
      border-radius: 12rpx;
    }
  }

  .c-detail-row {
    display: flex;
    align-items: flex-start;
    margin-top: 6rpx;

    .c-icon { font-size: 22rpx; margin-right: 8rpx; flex-shrink: 0; margin-top: 2rpx; }

    .c-detail {
      font-size: 24rpx;
      color: #666;
      line-height: 1.5;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  }

  .card-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 14rpx;
    margin-top: 18rpx;
    padding-top: 16rpx;
    border-top: 1rpx solid #F0EDE8;

    .action-btn {
      display: flex;
      align-items: center;
      gap: 6rpx;
      padding: 10rpx 22rpx;
      border-radius: 20rpx;

      &:active { opacity: 0.7; }

      .action-icon { font-size: 24rpx; }
      .action-label { font-size: 22rpx; font-weight: 500; }
    }

    .action-call {
      background: #E8F5EC;
      .action-label { color: #2D8B4E; }
    }

    .action-msg {
      background: #EAF3FF;
      .action-label { color: #1A73E8; }
    }

    .action-loc {
      background: #FFF3E0;
      .action-label { color: #E65100; }
    }
  }
}

.alpha-index {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 0 8rpx;
  width: 48rpx;

  .index-letter {
    font-size: 20rpx;
    color: #999;
    padding: 4rpx 0;
    line-height: 1.4;

    &.active { color: #2D8B4E; font-weight: 700; }
  }
}

.fab-btn {
  position: fixed;
  right: 40rpx;
  bottom: 180rpx;
  width: 100rpx;
  height: 100rpx;
  border-radius: 50%;
  background: #2D8B4E;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 8rpx 24rpx rgba(45, 139, 78, 0.4);

  &:active { opacity: 0.8; }

  .fab-text {
    font-size: 48rpx;
    color: #FFFFFF;
    font-weight: 300;
    margin-top: -4rpx;
  }
}
</style>
