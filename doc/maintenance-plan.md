# Family Tree（家族树）后期更新与维护计划

> 适用架构：uni-app (Vue 3) + uniCloud 支付宝云（免费版） + GitHub Pages (`ht-libra.top`) + Android APK  
> 当前线上版本：`v1.0.0`（2026-12-27 上线）

---

## 一、日常运维清单（每月仅需 1 分钟，成本 ¥0）

| 频率 | 维护项 | 操作方式 | 重要程度 |
|---|---|---|---|
| **每月 20 号** | **支付宝云免费空间 0 元续期** | 登录 [uniCloud 控制台](https://unicloud.dcloud.net.cn/) → `family-tree` → 到期前 15 天内点击免费续期 | ⭐⭐⭐ **极重要（忘续会停服清数据）** |
| **每季度** | **族谱数据导出备份** | 支付宝云控制台 → 云数据库 → 导出 `family`、`familyMember`、`memberContact`、`moments` 为 JSON 存到本地/网盘 | ⭐⭐⭐ **防误删与防丢失** |
| **每季度** | **检查云空间额度** | 查看云存储（5GB）、CDN 流量（1GB/月）、云函数调用量（1.5 万次/月）是否接近上限 | ⭐⭐ |

---

## 二、标准发版流程（SOP）

### 1. 只改了后端云函数（不需重打 App / H5）
1. 修改 `uniCloud-alipay/cloudfunctions/<模块>/index.obj.js`
2. HBuilderX 右键对应云函数 → **上传部署**
3. 提交 `family-tree` 仓库代码即可生效

### 2. 改了前端页面 → 更新网页版 H5（约 1 分钟）
1. HBuilderX：`发行 → 2 生成H5网站`（域名保持 `https://ht-libra.top/family-tree/h5`）
2. 将 `family-tree/unpackage/dist/build/web/` 全部文件覆盖复制到 `HTBLOG/family-tree/h5/`
3. 在 `HTBLOG` 仓库 `git add . && git commit && git push`（全家人刷新网页即生效）

### 3. 发新版安卓 App（约 5 分钟，家人免卸载覆盖升级）
1. 修改 `manifest.json`：递增 `versionName`（如 `1.0.1`）和 `versionCode`（如 `101`，必须严格大于上一版）
2. HBuilderX：`发行 → 1 App云打包`
   - 只勾 Android（apk）
   - 证书选 **「使用云端证书」**（保持签名一致才能覆盖安装）
   - **务必取消勾选**「快捷开屏广告」和「悬浮红包广告」
3. **归档历史 APK**：打开 GitHub `XiaoHuZi-design/family-tree` → Releases → 新建 Release（如 `v1.0.1`），写明更新日志并把新 `.apk` 上传为附件
4. **触发全员自动更新**：
   - 将新 APK 链接（GitHub Release 链接或支付宝云存储 CDN 链接）填入 `HTBLOG/family-tree/version.json`（同步更新 `versionName`、`versionCode`、`notes`）和 `HTBLOG/family-tree/index.html`
   - 推送 `HTBLOG` 到 GitHub → 家人打开安卓 App 自动弹出「发现新版本」一键更新！
5. **源码打标签**：在 `family-tree` 仓库执行 `git tag -a v1.0.1 -m "更新说明" && git push origin main --tags`

---

## 三、分阶段功能迭代路线图

### 阶段 1：`v1.0.1`（上线 1~2 周内 · 体验打磨）
- [ ] 打包带上已写好的**「启动自动检测更新 + 手动检查更新」**功能
- [ ] 替换默认 uni-app 图标，配置**家族树专属 App 图标（1024×1024）与启动页**
- [ ] 根据家人第一批真实使用反馈，修复机型兼容与字号/按钮大小（适老化放大字体选项）
- [ ] 如有需要，将 APK 下载地址迁至支付宝云「云存储」或 GitHub Releases，瘦身 `HTBLOG` 仓库

### 阶段 2：`v1.1.0`（上线 1~2 个月 · 核心增强）
- [ ] **可视化树形连线族谱图**：支持双指缩放、按分支展开/折叠、清晰展示夫妻与父子连线
- [ ] **一键导出族谱长图 / PDF**：方便打印留存或发微信群分享
- [ ] **农历生日 & 忌日 / 清明祭祖提醒**：在成员卡片增加公历/农历生卒年，首页提示近期亲友生日
- [ ] **家族权限管理页**：族主可在 App 内任命/撤销管理员、移交族主、合并重复录入的成员

### 阶段 3：`v1.2.0`（上线 3~6 个月 · 长期传承与拓展）
- [ ] **家族老照片相册**：按年代/事件归类珍贵老照片（独立于朋友圈，不沉底）
- [ ] **实时聊天增强（可选）**：如群聊高频使用，可免费升级接入 `uni-push 2.0` 离线消息提醒或利用支付宝云 WebSocket 做实时推送
- [ ] **微信小程序补齐（按需）**：
  - 20 人以内：个人小程序体验版（0 成本全功能）
  - 超过 20 人公开上线：按个人工具类目隐藏社交 Tab，或升级企业主体全功能上架

---

## 四、多 App 扩展与仓库管理规范（`ht-libra.top`）

1. **目录分区**：博客根目录保持整洁；`family-tree/` 保持独立；后续新增其他 App 统一放入 `HTBLOG/apps/<app-name>/`（并可建 `HTBLOG/apps/index.html` 作为个人作品合集页）。
2. **源码分离**：每个 App 使用独立 GitHub 源码仓库，不把源码放进 `HTBLOG`。
3. **大文件外置**：后续新 App 和新版 APK 全部托管到各自仓库的 **GitHub Releases** 或云存储 CDN，`HTBLOG` 仅存轻量的静态 HTML / JS / `version.json`，确保博客仓库永远轻快。

---

## 五、成本升级阈值参考

| 当前情况 | 建议方案 | 预估费用 |
|---|---|---|
| 亲友 50 人以内、正常发图文 | 继续用支付宝云**免费版**（每月手动 0 元续期） | **¥0 / 年** |
| 嫌每月手动续期麻烦，或图片流量偶尔超 1GB | 升配支付宝云**基础版**（约 ¥4.5/月） | **约 ¥54 / 年** |
| 以后想公开上架国内应用商店 + iOS App Store | 按需办理企业主体、软著、APP 备案、Apple Developer | 约 ¥1,500~2,300 / 首年 |
