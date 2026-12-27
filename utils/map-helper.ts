/**
 * 跨端地图工具：优先调用原生地图选点/导航，在 H5 或未配置地图 Key 时自动无感降级
 */

export interface MapPoint {
  name: string
  address: string
  latitude?: number
  longitude?: number
}

export function openMapLocation(point: {
  latitude: number
  longitude: number
  name?: string
  address?: string
}) {
  const title = point.name || point.address || '位置导航'
  const addr = point.address || title

  uni.openLocation({
    latitude: point.latitude,
    longitude: point.longitude,
    name: title,
    address: addr,
    fail: () => {
      // #ifdef H5
      const amapUrl = `https://uri.amap.com/marker?position=${point.longitude},${point.latitude}&name=${encodeURIComponent(title)}`
      window.open(amapUrl, '_blank')
      // #endif
      // #ifndef H5
      uni.setClipboardData({
        data: addr,
        success: () => uni.showToast({ title: '已复制地址，可粘贴到高德/百度地图导航', icon: 'none' })
      })
      // #endif
    }
  })
}

export function chooseMapLocation(placeholder = '请输入位置名称或详细地址'): Promise<MapPoint | null> {
  return new Promise((resolve) => {
    uni.chooseLocation({
      success: (res) => {
        const address = res.address
          ? (res.name && !res.address.includes(res.name) ? `${res.address} ${res.name}` : res.address)
          : (res.name || '')
        resolve({
          name: res.name || address || '位置',
          address,
          latitude: typeof res.latitude === 'number' ? res.latitude : undefined,
          longitude: typeof res.longitude === 'number' ? res.longitude : undefined
        })
      },
      fail: (err) => {
        if (err?.errMsg && err.errMsg.includes('cancel')) {
          resolve(null)
          return
        }
        // 未配置地图 Key 或无定位权限时，降级为手动输入地址
        uni.showModal({
          title: '输入位置',
          editable: true,
          placeholderText: placeholder,
          confirmColor: '#2D8B4E',
          success: (modalRes: any) => {
            const text = (modalRes?.content || '').trim()
            if (modalRes?.confirm && text) {
              resolve({ name: text, address: text })
            } else {
              resolve(null)
            }
          }
        })
      }
    })
  })
}
