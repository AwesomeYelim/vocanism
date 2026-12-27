import { Redirect, useLocalSearchParams } from "expo-router";

// 예전 레슨 길의 주소. 레슨 길은 섬 지도로 합쳤습니다(열어 둔 화면을 새로 고쳤을 때 빈 화면이 되지 않게)
export default function OldPath() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Redirect href={{ pathname: "/map", params: { deck: id } }} />;
}
