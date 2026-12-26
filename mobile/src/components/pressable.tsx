import {
  Platform,
  Pressable as Base,
  type PressableProps,
  View,
} from "react-native";

import { sound, type UiSound } from "@/game/sound";

// 누르면 소리가 나는 Pressable. 앱에서 누를 수 있는 것은 모두 react-native 것 대신 이것으로 만듭니다.
// sfx 는 소리의 종류이고, 누른 결과가 스스로 소리를 내는 것(답 고르기, 발음 듣기)은 null 로 둡니다.
// hitSlop(보이는 것보다 넓게 눌리는 폭)은 웹의 Pressable 이 모르는 값이라, 웹에서는 보이지 않는 칸을 그만큼 밖으로 넓혀 깝니다
export function Pressable({
  sfx = "tap",
  hitSlop,
  onPress,
  children,
  ...props
}: PressableProps & { sfx?: UiSound | null; hitSlop?: number }) {
  const wide = Platform.OS === "web" && !!hitSlop;
  return (
    <Base
      {...props}
      hitSlop={hitSlop}
      onPress={(e) => {
        if (sfx) sound.ui(sfx);
        onPress?.(e);
      }}
    >
      {wide
        ? (state) => (
            <>
              <View style={{ position: "absolute", inset: -hitSlop }} />
              {typeof children === "function" ? children(state) : children}
            </>
          )
        : children}
    </Base>
  );
}
