import { Image as ExpoImage } from "expo-image";
import { useVideoPlayer, VideoView } from "expo-video";
import React, { useEffect, useState } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

const VIDEO = require("../../assets/images/promo/full-house-cleaning.mp4");
const POSTER = require("../../assets/images/promo/home-top-banner.webp");

interface Props {
  /** Play only while visible (Home tab active) to save battery and data. */
  active: boolean;
  style?: StyleProp<ViewStyle>;
}

/**
 * Silent looping promo banner (behaves like a GIF). The 5 s clip is an MP4
 * (1.3 MB) instead of the original 15 MB GIF, with no visible quality loss.
 * The still poster shows until the first video frame is drawn.
 */
export function HomePromoVideo({ active, style }: Props) {
  const [firstFrameShown, setFirstFrameShown] = useState(false);
  const player = useVideoPlayer(VIDEO, (p) => {
    p.loop = true;
    p.muted = true;
  });

  useEffect(() => {
    if (active) player.play();
    else player.pause();
  }, [active, player]);

  return (
    <View style={[{ overflow: "hidden" }, style]}>
      <VideoView
        player={player}
        style={styles.fill}
        contentFit="cover"
        nativeControls={false}
        allowsPictureInPicture={false}
        surfaceType="textureView"
        onFirstFrameRender={() => setFirstFrameShown(true)}
      />
      {!firstFrameShown && (
        <ExpoImage source={POSTER} style={[StyleSheet.absoluteFill, styles.fill]} contentFit="cover" transition={0} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  // Explicit size: without it the web <video> renders at its native 788x442.
  fill: { width: "100%", height: "100%" },
});
