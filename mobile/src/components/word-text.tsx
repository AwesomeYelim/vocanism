import { useState } from "react";
import { Platform, StyleSheet, Text, type TextStyle } from "react-native";

import { colors } from "@/components/theme";
import { say } from "@/game/speech";
import { lookupMeaning } from "@/web-api";

// 영어가 섞인 글. iPhone 앱에서는 영어 단어를 누르면 읽어 주고 뜻을 바로 아래에 보여 줍니다.
// 브라우저에서는 드래그로 보는 SelectionTranslate 가 있어 그냥 글로 둡니다
export function WordText({ text, style }: { text: string; style?: TextStyle }) {
  const [picked, setPicked] = useState<{
    word: string;
    meaning: string;
  } | null>(null);

  if (Platform.OS === "web")
    return (
      <Text selectable style={style}>
        {text}
      </Text>
    );

  const pick = async (token: string) => {
    const word = token.replace(/^[^A-Za-z]+|[^A-Za-z'-]+$/g, "");
    if (!word) return;
    say(word);
    setPicked({ word, meaning: "…" });
    const meaning = await lookupMeaning(word);
    setPicked({ word, meaning: meaning ?? "뜻을 찾지 못했어요" });
  };

  return (
    <>
      <Text style={style}>
        {text.split(/(\s+)/).map((token, i) =>
          /[A-Za-z]/.test(token) ? (
            <Text
              key={i}
              onPress={() => pick(token)}
              style={
                picked?.word ===
                  token.replace(/^[^A-Za-z]+|[^A-Za-z'-]+$/g, "") && styles.on
              }
            >
              {token}
            </Text>
          ) : (
            token
          ),
        )}
      </Text>
      {picked && (
        <Text style={styles.meaning}>
          {picked.word}: {picked.meaning}
        </Text>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  on: { backgroundColor: colors.warnSoft },
  meaning: {
    fontSize: 14,
    color: colors.optionText,
    backgroundColor: colors.option,
    alignSelf: "flex-start",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
    overflow: "hidden",
  },
});
