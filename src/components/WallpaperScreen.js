import { ImageBackground, View } from 'react-native'

export function wallpaperSource(wallpaper) {
  const currentWallpaper = wallpaper?.currentWallpaper
  return currentWallpaper?.uri
    ? { uri: currentWallpaper.uri }
    : require('../../assets/wallpaper.png')
}

export default function WallpaperScreen({ wallpaper, children, style }) {
  return (
    <ImageBackground
      source={wallpaperSource(wallpaper)}
      style={[{ flex: 1, backgroundColor: '#12121a' }, style]}
      resizeMode='cover'
    >
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' }}>
        {children}
      </View>
    </ImageBackground>
  )
}
