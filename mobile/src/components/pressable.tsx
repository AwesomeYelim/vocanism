import { Pressable as Base, type PressableProps } from "react-native";

import { sound, type UiSound } from "@/game/sound";

// 누르면 소리가 나는 Pressable. 앱에서 누를 수 있는 것은 모두 react-native 것 대신 이것으로 만듭니다.
// sfx 는 소리의 종류이고, 누른 결과가 스스로 소리를 내는 것(답 고르기, 발음 듣기)은 null 로 둡니다
export function Pressable({
  sfx = "tap",
  onPress,
  ...props
}: PressableProps & { sfx?: UiSound | null }) {
  return (
    <Base
      {...props}
      onPress={(e) => {
        if (sfx) sound.ui(sfx);
        onPress?.(e);
      }}
    />
  );
}
