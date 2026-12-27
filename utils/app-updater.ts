/**
 * 安卓 App 零元自动检测更新工具
 * 每次发新版只需更新 https://ht-libra.top/family-tree/version.json 中的 versionCode 与 apkUrl
 */

const VERSION_CHECK_URL = 'https://ht-libra.top/family-tree/version.json'

interface RemoteVersionInfo {
  versionName: string
  versionCode: number
  forceUpdate?: boolean
  notes?: string
  apkUrl: string
  downloadPage?: string
}

export function checkAppUpdate(manual = false) {
  // #ifndef APP-PLUS
  if (manual) {
    uni.showToast({ title: '当前网页版已自动保持最新', icon: 'none' })
  }
  return
  // #endif

  // #ifdef APP-PLUS
  plus.runtime.getProperty(plus.runtime.appid || '', (widgetInfo) => {
    const currentCode = Number(widgetInfo.versionCode || 100)
    const currentName = widgetInfo.version || '1.0.0'

    uni.request({
      url: `${VERSION_CHECK_URL}?t=${Date.now()}`,
      method: 'GET',
      timeout: 8000,
      success: (res: any) => {
        const remote = res?.data as RemoteVersionInfo | undefined
        if (!remote || typeof remote.versionCode !== 'number') {
          if (manual) uni.showToast({ title: '暂未获取到版本信息', icon: 'none' })
          return
        }

        if (remote.versionCode > currentCode) {
          uni.showModal({
            title: `发现新版本 v${remote.versionName}`,
            content: remote.notes || '修复已知问题并优化使用体验，建议立即更新。',
            showCancel: !remote.forceUpdate,
            cancelText: '稍后再说',
            confirmText: '立即更新',
            confirmColor: '#2D8B4E',
            success: (modalRes) => {
              if (!modalRes.confirm) return
              downloadAndInstallApk(remote)
            }
          })
        } else if (manual) {
          uni.showToast({ title: `当前已是最新版 v${currentName}`, icon: 'none' })
        }
      },
      fail: () => {
        if (manual) uni.showToast({ title: '检查更新失败，请检查网络', icon: 'none' })
      }
    })
  })
  // #endif
}

// #ifdef APP-PLUS
function downloadAndInstallApk(remote: RemoteVersionInfo) {
  const targetUrl = remote.apkUrl || remote.downloadPage
  if (!targetUrl) return

  if (!targetUrl.toLowerCase().endsWith('.apk')) {
    plus.runtime.openURL(targetUrl)
    return
  }

  uni.showLoading({ title: '正在下载新版本...', mask: true })
  const task = uni.downloadFile({
    url: targetUrl,
    success: (dlRes) => {
      uni.hideLoading()
      if (dlRes.statusCode === 200 && dlRes.tempFilePath) {
        plus.runtime.install(
          dlRes.tempFilePath,
          { force: true },
          () => {
            // 安装界面已拉起
          },
          () => {
            // 部分机型拒绝应用内拉起安装时，自动降级用浏览器打开下载页
            plus.runtime.openURL(remote.downloadPage || targetUrl)
          }
        )
      } else {
        plus.runtime.openURL(remote.downloadPage || targetUrl)
      }
    },
    fail: () => {
      uni.hideLoading()
      uni.showToast({ title: '应用内下载失败，正在打开浏览器下载', icon: 'none' })
      setTimeout(() => {
        plus.runtime.openURL(remote.downloadPage || targetUrl)
      }, 600)
    }
  })

  task.onProgressUpdate((p) => {
    if (p.progress > 0 && p.progress < 100) {
      uni.showLoading({ title: `下载中 ${p.progress}%`, mask: true })
    }
  })
}
// #endif
