import { CameraView, useCameraPermissions, useMicrophonePermissions, type CameraMode } from 'expo-camera';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState, type ReactNode, type Ref } from 'react';
import { Linking, StyleSheet, Text, View, type DimensionValue } from 'react-native';
import Svg, { Ellipse, Path } from 'react-native-svg';

import { colors, fontFamily, radius } from '@/theme';

import { Button } from './button';

type Guide = 'oval' | 'arch';

type CameraStageProps = {
  height: number;
  guide?: Guide;
  caption?: string;
  /** Show the live front camera. When false, `children` fill the stage instead (a preview). */
  live: boolean;
  mode?: CameraMode;
  /** Needed for video with sound. */
  needsMicrophone?: boolean;
  /** Records without sound (video selfie). */
  mute?: boolean;
  cameraRef?: Ref<CameraView>;
  onReady?: () => void;
  /** Overlays on the live camera (timer, record button), or the preview when not live. */
  children?: ReactNode;
};

/**
 * Dark rounded stage from frames 03, 05 and 08: front camera, a dashed face guide and a
 * caption. Handles camera (and microphone) permission inside the stage. The camera is
 * unmounted while the screen is out of focus, because only one preview can run at a time.
 */
export function CameraStage({
  height,
  guide = 'oval',
  caption,
  live,
  mode = 'picture',
  needsMicrophone = false,
  mute = false,
  cameraRef,
  onReady,
  children,
}: CameraStageProps) {
  const [camera, requestCamera] = useCameraPermissions();
  const [mic, requestMic] = useMicrophonePermissions();
  const [focused, setFocused] = useState(true);

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  const missing = !camera?.granted ? 'camera' : needsMicrophone && !mic?.granted ? 'microphone' : null;
  const loadingPermissions = !camera || (needsMicrophone && !mic);

  let body: ReactNode;
  if (!live) {
    body = children;
  } else if (loadingPermissions) {
    body = null;
  } else if (missing) {
    const response = missing === 'camera' ? camera : mic;
    const canAsk = response?.canAskAgain !== false;
    body = (
      <View style={styles.permission}>
        <Text style={styles.permissionText}>
          {missing === 'camera'
            ? 'Choosy needs your camera for this step. It is only used inside the app.'
            : 'Your video intro needs sound, so Choosy needs your microphone.'}
        </Text>
        <Button
          label={canAsk ? `Allow ${missing}` : 'Open settings'}
          variant="secondary"
          size={48}
          onPress={() => (canAsk ? (missing === 'camera' ? requestCamera() : requestMic()) : Linking.openSettings())}
          style={styles.permissionButton}
        />
      </View>
    );
  } else {
    body = (
      <>
        {focused && (
          <CameraView
            ref={cameraRef}
            style={StyleSheet.absoluteFill}
            facing="front"
            mode={mode}
            mute={mute}
            videoQuality="720p"
            onCameraReady={onReady}
          />
        )}
        <GuideShape guide={guide} height={height} />
        {caption ? <Text style={styles.caption}>{caption}</Text> : null}
        {children}
      </>
    );
  }

  return (
    <View style={[styles.stage, { height }]} accessibilityLabel={caption}>
      {body}
    </View>
  );
}

function GuideShape({ guide, height }: { guide: Guide; height: number }) {
  // Sizes from the design: oval 150×196 in a 250 stage, 180×236 in 340; arch 210×270 in 380.
  const w = guide === 'arch' ? 210 : height >= 300 ? 180 : 150;
  const h = guide === 'arch' ? 270 : height >= 300 ? 236 : 196;
  const stroke = 'rgba(255,255,255,0.75)';
  return (
    <View pointerEvents="none" style={styles.guideWrap}>
      <Svg width={w + 4} height={h + 4}>
        {guide === 'oval' ? (
          <Ellipse cx={w / 2 + 2} cy={h / 2 + 2} rx={w / 2} ry={h / 2} stroke={stroke} strokeWidth={2} strokeDasharray="6 5" fill="none" />
        ) : (
          <Path
            d={`M2 ${h + 2 - 24} V${2 + w / 2} A${w / 2} ${w / 2} 0 0 1 ${w + 2} ${2 + w / 2} V${h + 2 - 24} A24 24 0 0 1 ${w + 2 - 24} ${h + 2} H${2 + 24} A24 24 0 0 1 2 ${h + 2 - 24} Z`}
            stroke={stroke}
            strokeWidth={2}
            strokeDasharray="6 5"
            fill="none"
          />
        )}
      </Svg>
    </View>
  );
}

/** Small translucent pill for timers on the stage ("0:07 / 0:15"). */
export function StagePill({ children, top = 14, right = 14 }: { children: ReactNode; top?: DimensionValue; right?: DimensionValue }) {
  return (
    <View style={[styles.pill, { top, right }]}>
      <Text style={styles.pillText}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: {
    borderRadius: radius.xxl,
    backgroundColor: colors.ink,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  guideWrap: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' },
  caption: {
    position: 'absolute',
    bottom: 16,
    left: 12,
    right: 12,
    textAlign: 'center',
    fontFamily: fontFamily.body500,
    fontSize: 14,
    lineHeight: 20,
    color: colors.surface,
    textShadowColor: 'rgba(0,0,0,0.5)',
    textShadowRadius: 4,
  },
  permission: { paddingHorizontal: 24, alignItems: 'center', gap: 16 },
  permissionText: { fontFamily: fontFamily.body500, fontSize: 15, lineHeight: 22, color: colors.surface, textAlign: 'center' },
  permissionButton: { alignSelf: 'center' },
  pill: {
    position: 'absolute',
    height: 30,
    paddingHorizontal: 12,
    borderRadius: 15,
    // Dark scrim so the timer reads on a bright camera feed too.
    backgroundColor: 'rgba(30,20,48,0.55)',
    justifyContent: 'center',
  },
  pillText: { fontFamily: fontFamily.body600, fontSize: 13, color: colors.surface, fontVariant: ['tabular-nums'] },
});
