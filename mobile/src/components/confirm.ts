import { Alert, Platform } from "react-native";

// 되돌리기 어려운 일 앞에서 한 번 더 묻습니다. 웹의 Alert 는 버튼을 띄우지 못해 브라우저 확인 창을 씁니다
export function confirm(
  title: string,
  message: string,
  action: string,
  onConfirm: () => void,
) {
  if (Platform.OS === "web") {
    if (window.confirm(message)) onConfirm();
    return;
  }
  Alert.alert(title, message, [
    { text: "취소", style: "cancel" },
    { text: action, style: "destructive", onPress: onConfirm },
  ]);
}
