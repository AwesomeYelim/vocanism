import { useIsFocused } from "expo-router";
import {
  type ComponentRef,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  Image,
  Platform,
  StyleSheet,
  View,
  type ViewStyle,
} from "react-native";

import { space } from "@/game/space";
import type { SpaceView } from "@/game/space-view";

// 화면에서 우주가 보일 빈자리. 이 자리의 높이를 재서 장면에 알려 주면 달토끼와 별이 그 안으로 날아옵니다.
// 장면을 그릴 수 없으면(폰 앱, WebGL 이 없는 브라우저) 달토끼 그림을 놓습니다
export function SpaceZone({
  view,
  style,
}: {
  view: SpaceView;
  style?: ViewStyle;
}) {
  const failed = useSyncExternalStore(
    space.subscribe,
    space.failed,
    space.failed,
  );
  const focused = useIsFocused();
  const box = useRef<ComponentRef<typeof View>>(null);
  const [zone, setZone] = useState<[number, number] | null>(null);

  // 웹의 줄여 본 화면에서도 맞게, 화면 높이에 대한 비율로 잽니다.
  // 크기는 그대로이고 자리만 바뀌는 일도 있어 다시 그릴 때마다 잽니다
  const measure = () => {
    if (Platform.OS !== "web") return;
    const el = box.current as unknown as HTMLElement | null;
    const root = document.getElementById("root")!.getBoundingClientRect();
    const rect = el?.getBoundingClientRect();
    if (!rect?.height || !root.height) return;
    const at = (y: number) =>
      Math.round(((y - root.top) / root.height) * 1000) / 1000;
    const [top, bottom] = [at(rect.top), at(rect.bottom)];
    setZone((now) =>
      now?.[0] === top && now[1] === bottom ? now : [top, bottom],
    );
  };
  useEffect(measure);

  useEffect(() => {
    if (focused && zone) space.show({ ...view, zone });
  }, [focused, zone, view]);

  return (
    <View ref={box} onLayout={measure} style={[styles.zone, style]}>
      {failed && (
        <Image
          source={require("../../assets/images/space/rabbit.webp")}
          style={styles.picture}
          resizeMode="contain"
          accessibilityIgnoresInvertColors
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  zone: { flex: 1, alignItems: "center", justifyContent: "center" },
  picture: { width: "100%", height: "100%", maxHeight: 260 },
});
