<template>
  <view class="legal-page">
    <view class="tabs">
      <view class="tab-item" :class="{ active: activeTab === 'user' }" @tap="switchTab('user')">
        <text class="tab-text">用户服务协议</text>
      </view>
      <view class="tab-item" :class="{ active: activeTab === 'privacy' }" @tap="switchTab('privacy')">
        <text class="tab-text">隐私保护政策</text>
      </view>
    </view>

    <scroll-view scroll-y class="content-scroll">
      <view v-if="activeTab === 'user'" class="doc-card">
        <text class="doc-title">家族树用户服务协议</text>
        <text class="doc-date">生效日期：2026年1月1日</text>

        <text class="sec-title">一、服务说明</text>
        <text class="sec-text">“家族树”是一款面向家族成员的私密社交与族谱记录工具，提供家族成员管理、通讯录、家庭/坟位地址导航、家族朋友圈与消息沟通服务。</text>

        <text class="sec-title">二、账号注册与使用规范</text>
        <text class="sec-text">1. 您可以通过微信授权、手机号验证码或 Apple 账号登录使用本服务。\n2. 您应保证所填写的家族成员信息已获得相关亲属同意，不得侵犯他人隐私权、肖像权或名誉权。\n3. 禁止发布任何违反国家法律法规、涉黄涉暴、诈骗、骚扰或侵权内容，违规内容一经核实将被删除并封禁账号。</text>

        <text class="sec-title">三、家族数据与权限</text>
        <text class="sec-text">家族内部资料仅对同一家族已加入成员可见。族主与管理员负责本家族成员资料与邀请码的管理，请妥善保管家族邀请码，切勿向无关人员泄露。</text>

        <text class="sec-title">四、账号注销与终止服务</text>
        <text class="sec-text">您可随时在「我的 -> 账号注销」中申请永久注销账号。注销后我们将依法清除您的个人登录凭证与隐私信息。</text>

        <text class="sec-title">五、联系我们</text>
        <text class="sec-text">如对本协议有疑问或需要举报违规内容，请通过应用内举报功能或联系运营团队（上线前请替换为您的真实客服邮箱与主体名称）。</text>
      </view>

      <view v-else class="doc-card">
        <text class="doc-title">家族树隐私保护政策</text>
        <text class="doc-date">更新日期：2026年1月1日</text>

        <text class="sec-title">一、我们收集的信息及用途</text>
        <text class="sec-text">1. 账号信息：手机号、微信 OpenID/UnionID、Apple 账号标识、昵称与头像，用于登录鉴权与身份展示。\n2. 位置信息：仅在您主动点击“选择位置 / 查看坟位导航 / 发送位置”时调用定位权限，不会在后台持续采集。\n3. 相册与相机：仅在您主动上传头像、发布朋友圈图片或发送聊天图片时使用。\n4. 家族联系信息：您主动录入的家族成员手机号、微信号、住址及坟位信息，仅在同族成员范围内展示。</text>

        <text class="sec-title">二、信息存储与安全</text>
        <text class="sec-text">所有数据存储于中华人民共和国境内的合规云服务器（阿里云 uniCloud），并采用权限隔离与传输加密机制，非同族用户无法访问您的家族资料。</text>

        <text class="sec-title">三、第三方 SDK 说明</text>
        <text class="sec-text">为实现登录、地图导航与图片存储，本应用可能接入微信开放平台 SDK、高德/腾讯地图服务及阿里云服务，均遵循最小必要原则收集信息（上线前请根据实际勾选的 SDK 模块补全完整清单与官网隐私链接）。</text>

        <text class="sec-title">四、您的权利</text>
        <text class="sec-text">您有权查询、更正、删除您提交的个人信息，也可在「我的」页面随时撤回授权或永久注销账号。</text>

        <text class="sec-title">五、主体与联系方式</text>
        <text class="sec-text">开发者/运营主体：【请替换为您的企业或个人主体名称】\n联系邮箱：【请替换为真实客服邮箱】</text>
      </view>
    </scroll-view>
  </view>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'

const activeTab = ref<'user' | 'privacy'>('user')

const switchTab = (tab: 'user' | 'privacy') => {
  activeTab.value = tab
  uni.setNavigationBarTitle({ title: tab === 'privacy' ? '隐私政策' : '用户协议' })
}

onLoad((options: any) => {
  if (options?.type === 'privacy') {
    switchTab('privacy')
  } else {
    switchTab('user')
  }
})
</script>

<style lang="scss" scoped>
.legal-page {
  height: 100vh;
  display: flex;
  flex-direction: column;
  background: #F8F6F2;
}

.tabs {
  display: flex;
  background: #FFFFFF;
  border-bottom: 1rpx solid #EAE6E0;

  .tab-item {
    flex: 1;
    height: 88rpx;
    display: flex;
    align-items: center;
    justify-content: center;
    position: relative;

    .tab-text {
      font-size: 28rpx;
      color: #666;
    }

    &.active {
      .tab-text {
        color: #2D8B4E;
        font-weight: 600;
      }

      &::after {
        content: '';
        position: absolute;
        bottom: 0;
        width: 80rpx;
        height: 6rpx;
        border-radius: 3rpx;
        background: #2D8B4E;
      }
    }
  }
}

.content-scroll {
  flex: 1;
  padding: 24rpx;
}

.doc-card {
  background: #FFFFFF;
  border-radius: 20rpx;
  padding: 36rpx 32rpx 60rpx;
  box-shadow: 0 2rpx 12rpx rgba(0, 0, 0, 0.04);
}

.doc-title {
  display: block;
  font-size: 36rpx;
  font-weight: bold;
  color: #2C2C2C;
  margin-bottom: 8rpx;
}

.doc-date {
  display: block;
  font-size: 24rpx;
  color: #999;
  margin-bottom: 32rpx;
}

.sec-title {
  display: block;
  font-size: 30rpx;
  font-weight: 600;
  color: #2D8B4E;
  margin-top: 28rpx;
  margin-bottom: 12rpx;
}

.sec-text {
  display: block;
  font-size: 26rpx;
  color: #444;
  line-height: 1.8;
  white-space: pre-line;
}
</style>
