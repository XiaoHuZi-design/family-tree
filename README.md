# Family Tree · 家族树

<p align="center">
  <img src="static/icons/android-192.png" width="96" height="96" alt="家族树 Logo" />
</p>

一款面向亲友与家族的私密族谱与社交应用，支持**按亲属关系自动计算辈分并全族自动重排（不限 4 代）**、亲友邀请链接认领与协作补充、家族通讯录、家庭住址与坟位地图导航、家族朋友圈及私聊/群聊。

- **在线入口（H5 网页版 + 安卓 APK 下载）**：https://ht-libra.top/family-tree/
- **网页版直达（苹果 / 安卓微信内免下载使用）**：https://ht-libra.top/family-tree/h5/
- **当前版本**：`v1.0.1`

---

## 设计预览

<table>
  <tr>
    <td align="center"><b>登录</b></td>
    <td align="center"><b>家族树</b></td>
    <td align="center"><b>通讯录</b></td>
  </tr>
  <tr>
    <td><img src="doc/design/login.jpg" width="240" /></td>
    <td><img src="doc/design/家族树.jpg" width="240" /></td>
    <td><img src="doc/design/通讯录.jpg" width="240" /></td>
  </tr>
  <tr>
    <td align="center"><b>朋友圈</b></td>
    <td align="center"><b>消息</b></td>
    <td align="center"><b>我的</b></td>
  </tr>
  <tr>
    <td><img src="doc/design/朋友圈.jpg" width="240" /></td>
    <td><img src="doc/design/消息.jpg" width="240" /></td>
    <td><img src="doc/design/我的.jpg" width="240" /></td>
  </tr>
</table>

<details>
<summary>查看更多设计稿</summary>

| 新建家族树 | 空状态 | 添加成员 |
|:---:|:---:|:---:|
| <img src="doc/新建家族树页.jpg" width="240" /> | <img src="doc/新空家族树.jpg" width="240" /> | <img src="doc/添加成员.jpg" width="240" /> |

</details>

---

## 核心功能

### 1. 智能家族树（自动排辈 + 亲友协作）
- **亲属关系自动算辈分与全族重排**：添加成员时只需选「参照亲属 + 关系称谓」（如“胡腾的父亲 / 爷爷 / 堂哥 / 儿子”），系统自动计算辈分偏移、挂接血脉节点并全族归一化重排，支持最高 20 代上下无限扩展
- **个人视角动态辈分标签**：每位亲戚登录后自动以自己为「吾辈（我）」换算长辈/晚辈称谓（曾祖辈 / 祖辈 / 父辈 / 吾辈 / 子辈 / 孙辈）
- **一键邀请链接 & 认领入谱**：生成 6 位家族邀请码与直达链接，亲戚点开注册后可「认领已有卡片（防重复）」或「按亲属关系自动排辈加入」，全族接力完善族谱

### 2. 通讯录与坟位导航
- 姓氏拼音字母索引 + 姓名/手机号搜索
- 记录手机号、微信号、家庭住址、坟位地址与经纬度坐标
- 一键拨打电话、发起私聊、地图选点与坟位导航（H5 端无地图 Key 时自动免费降级跳转高德网页导航）

### 3. 家族朋友圈
- 家族内部私密动态（文字 + 最多 9 张图片上传 + 位置标记）
- 点赞、评论展示、上拉分页、删除动态与违规内容举报

### 4. 消息与群聊
- 创建家族时自动建立「家族大家族群」，支持随时新建主题群聊与私聊
- 支持文字、图片、位置消息收发，自动滚底与 TabBar 未读红点提醒

### 5. 账号、管理与自动更新
- **零短信费多端互通账号**：支持手机号 + 密码注册登录（服务端 `scrypt` 加盐哈希存储），预留微信小程序一键登录与跨端密码绑定
- **多家族管理**：支持创建/加入/切换多个家族、查看与刷新邀请码、编辑个人昵称与头像
- **合规与更新**：内置用户服务协议、隐私政策、永久注销账号、安卓 App 启动自动检测 `version.json` 弹窗覆盖升级

---

## 技术架构

| 层 | 技术 | 说明 |
|---|---|---|
| 前端 | uni-app (Vue 3 + TypeScript + Pinia) | 一套代码输出 H5 网页版 / Android App / 微信小程序 |
| 后端 | uniCloud 支付宝云 (Serverless) | 4 个云对象（`co-user` / `co-family` / `co-moments` / `co-chat`），256MB 轻量配置 |
| 数据库 & 存储 | uniCloud DB + 支付宝云存储 | 11 张 Schema 约束表，所有读写经云对象同族权限校验 |
| 静态托管 | GitHub Pages (`ht-libra.top`) | 托管入口页、H5 手机网页版、隐私政策及 `version.json` |
| 地图兼容 | 原生地图 + 高德网页降级 | 小程序/App 原生调用，H5 端免 Key 自动降级高德网页导航 |

---

## 项目结构

```text
family-tree/
├── api/                              # 前端 API 封装（统一调用 uniCloud 云对象）
├── pages/
│   ├── family-tree/                  # 家族树首页 + 亲友邀请加入/认领向导页
│   ├── contacts/                     # 字母索引通讯录
│   ├── moments/                      # 家族朋友圈 + 发布动态
│   ├── chat/ & chat-detail/          # 会话列表 + 私聊/群聊详情
│   ├── member/                       # 成员详情 + 智能亲属排辈添加/编辑页
│   ├── mine/                         # 我的 + 家族管理与邀请码
│   ├── login/                        # 登录与注册（密码 + 小程序微信一键登录）
│   └── legal/                        # 用户服务协议与隐私政策
├── stores/                           # Pinia 状态管理（user / family / chat）
├── utils/
│   ├── kinship.ts                    # 亲属关系偏移表、视角辈分标签、邀请文案生成
│   ├── map-helper.ts                 # 跨端地图选点与导航（含 H5 零 Key 降级）
│   ├── app-updater.ts                # 安卓 App 自动检测更新与覆盖安装
│   └── mock-config.ts                # 本地 Mock 调试开关（上线生产须为 false）
├── uniCloud-alipay/                  # 支付宝云后端代码与数据库 Schema
│   ├── cloudfunctions/               # co-user / co-family / co-moments / co-chat
│   ├── database/                     # 11 张数据表 Schema（含 smsCode / contentReport）
│   └── common/                       # 公共权限与错误码工具
├── static/
│   ├── icons/                        # 全套 Android / iOS / Web 专属家族树图标
│   └── tabbar/                       # 81×81 高清线性底部导航图标
└── doc/
    ├── web-ht-libra/                 # 部署到 ht-libra.top/family-tree/ 的入口页与 version.json
    ├── maintenance-plan.md           # 详细运维与发版 SOP 文档
    └── design/                       # UI 设计稿
```

---

## 个人/亲友自用成本

| 项目 | 费用 | 说明 |
|---|---|---|
| HBuilderX 开发与云打包（100MB 内） | **¥0** | 使用云端证书，关闭广告联盟勾选 |
| uniCloud 支付宝云（免费版） | **¥0** | 1.5 万次/月云函数 + 5GB 云存储 + 62 万次/月读库（每月手动 0 元续期） |
| GitHub Pages 托管（`ht-libra.top`） | **¥0** | 托管 H5 网页版、入口下载页与 `version.json` |
| 账号登录（手机号 + 密码） | **¥0** | 无需企业短信签名与微信开放平台认证 |
| **当前实际总成本** | **¥0 / 年** | 如嫌每月手动续期，可按需升配支付宝云基础版（约 ¥4.5/月） |

---

## 快速开发与多端部署

### 1. 环境要求
- [HBuilderX](https://www.dcloud.io/hbuilderx.html) 3.97+（支付宝云要求）
- 关联 uniCloud 支付宝云服务空间（`uniCloud-alipay`）

### 2. 部署步骤
1. 用 HBuilderX 打开项目，右键 `uniCloud-alipay` → 关联支付宝云服务空间
2. 右键 `uniCloud-alipay/database` → **上传所有 DB Schema**（首次勾选「全部创建」）
3. 右键 `uniCloud-alipay/cloudfunctions` → **上传所有云函数**
4. 在支付宝云控制台「跨域配置」添加 H5 域名（如 `https://ht-libra.top`）
5. 确认 `utils/mock-config.ts` 中 `USE_MOCK = false`
6. 发行 H5（`发行 → 生成H5网站`）与安卓 APK（`发行 → App云打包`，选云端证书并关闭广告联盟）

### 3. 后续接入微信小程序（约 10 分钟即可开启）
代码已预留完整的微信小程序适配（`wxLogin` 真实 `jscode2session`、微信一键登录按钮、`onShareAppMessage` 邀请卡片及 `manifest.json` 权限配置），后续需要开启时仅需：
1. 在 `uniCloud-alipay/cloudfunctions/co-user/config.js` 填入微信小程序 `WX_MP_SECRET` 并重新上传 `co-user`
2. 在微信公众平台配置服务器合法域名（支付宝云接口域名）
3. HBuilderX 执行 `发行 → 发布到微信小程序` → 微信开发者工具上传：
   - **≤ 20 人亲友内用**：直接设为**体验版**（0 审核、0 备案、全功能）
   - **公开上架**：个人主体需按工具类目隐藏社交 Tab；企业主体可直接全功能提审（需补接微信内容安全接口 `msgSecCheck`）

---

## 后续开发与维护计划

> 完整操作细节与 SOP 见 [doc/maintenance-plan.md](doc/maintenance-plan.md)

### 一、日常零成本运维
- **每月 20 号**：登录 uniCloud 控制台，在到期前 15 天内为支付宝云免费空间点一次 **0 元续期**（避免到期停服释放数据）
- **每季度一次**：在云数据库控制台导出 `family`、`familyMember`、`memberContact`、`moments` 的 JSON 备份到本地/网盘，并检查免费额度使用情况

### 二、版本发版与历史留档规范
- **本仓库（`family-tree`）**：保存完整源码历史，每次发版递增 `manifest.json` 的 `versionName` / `versionCode` 并打 Git Tag（`v1.0.0`、`v1.0.1`…），对应历史 APK 上传至 GitHub Releases 永久归档
- **网站仓库（`HTBLOG`）**：仅保留线上最新 1 份 H5 与下载配置；更新 `HTBLOG/family-tree/version.json` 后，已安装 `v1.0.1+` 的安卓 App 启动会自动弹窗提醒一键覆盖升级
- **多 App 扩展防乱**：`family-tree/` 独立存放；后续其他新 App 统一收纳至 `HTBLOG/apps/<app-name>/`，大文件 APK 外置到各自仓库 Releases 或云存储，保持博客仓库轻快整洁

### 三、功能迭代路线图

| 版本 | 目标周期 | 计划内容 |
|---|---|---|
| **`v1.0.0`** ✅ | 2026-12 | 支付宝云迁移、亲属关系自动排辈与全族重排、亲友邀请认领、H5 + 安卓 APK 首次上线 |
| **`v1.0.1`** ✅ | 2026-12 | 专属家族树 App 图标、清晰线性 TabBar 图标、弹窗/输入框/提示条文字遮挡修复、App 自动检测更新 |
| **`v1.1.0`** | 上线 1~2 个月 | 可视化树形连线族谱图（双指缩放 + 一键导出高清长图/PDF）、公历/农历生日与忌日提醒、族主 App 内角色管理与重复成员合并、长辈大字模式 |
| **`v1.2.0`** | 上线 3~6 个月 | 家族老照片专属相册（按年份/事件归档）、聊天实时推送增强（`uni-push 2.0` / WebSocket）、按需启用微信小程序版 |

---

## License

MIT
