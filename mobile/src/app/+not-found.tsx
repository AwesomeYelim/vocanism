import { Redirect } from "expo-router";

// 없는 주소로 열면 첫 화면으로 갑니다(예전 앱의 /map 과 /path/… 주소로 열어 둔 창도)
export default function NotFound() {
  return <Redirect href="/" />;
}
