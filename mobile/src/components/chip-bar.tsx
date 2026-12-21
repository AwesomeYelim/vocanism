import { type ComponentRef, type ReactNode, useEffect, useRef } from "react";
import { Platform, ScrollView, type ViewStyle } from "react-native";

type Props = {
  children: ReactNode;
  style?: ViewStyle;
  contentContainerStyle?: ViewStyle;
};

// 옆으로 넘기는 칩 줄. 폰은 손가락으로 밀고,
// PC 웹은 마우스로 끌거나 휠(위아래)을 굴려 옆으로 옮기고, 아래에 스크롤 막대를 보여 줍니다
export function ChipBar({ children, style, contentContainerStyle }: Props) {
  const ref = useRef<ComponentRef<typeof ScrollView>>(null);
  const web = Platform.OS === "web";

  useEffect(() => {
    if (!web) return;
    const node = ref.current?.getScrollableNode() as HTMLElement | undefined;
    if (!node) return;
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      e.preventDefault();
      node.scrollLeft += e.deltaY;
    };
    // 마우스로 끌어서 옮기기. 끌었으면 손을 뗄 때 칩이 눌리지 않게 막습니다
    let startX = 0;
    let startLeft = 0;
    let down = false;
    let dragged = false;
    const onDown = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      down = true;
      dragged = false;
      startX = e.clientX;
      startLeft = node.scrollLeft;
    };
    const onMove = (e: PointerEvent) => {
      if (!down) return;
      const dx = e.clientX - startX;
      if (Math.abs(dx) > 5) dragged = true;
      if (dragged) node.scrollLeft = startLeft - dx;
    };
    const onUp = () => {
      down = false;
    };
    const onClick = (e: MouseEvent) => {
      if (!dragged) return;
      e.stopPropagation();
      e.preventDefault();
      dragged = false;
    };
    node.addEventListener("wheel", onWheel, { passive: false });
    node.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    node.addEventListener("click", onClick, true);
    return () => {
      node.removeEventListener("wheel", onWheel);
      node.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      node.removeEventListener("click", onClick, true);
    };
  }, [web]);

  return (
    <ScrollView
      ref={ref}
      horizontal
      showsHorizontalScrollIndicator={web}
      style={style}
      contentContainerStyle={contentContainerStyle}
    >
      {children}
    </ScrollView>
  );
}
