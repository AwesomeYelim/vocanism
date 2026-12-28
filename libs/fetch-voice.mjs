// 발음을 만드는 모델(Kokoro-82M, Apache 2.0)과 목소리를 voice 폴더에 받습니다. 92MB 라 저장소에 넣지 않고 빌드 때 받습니다.
// 이미 받아 둔 파일은 다시 받지 않습니다. 못 받으면 빌드를 멈춥니다(소리 없는 판이 배포되지 않게)
import { mkdir, rename, stat, writeFile } from 'node:fs/promises';

const FROM =
  'https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/1939ad2a8e416c0acfeecc08a694d14ef25f2231';
const TO = new URL('../voice/', import.meta.url);
const FILES = {
  'model.onnx': 'onnx/model_quantized.onnx',
  'voice.bin': 'voices/af_heart.bin',
  'tokenizer.json': 'tokenizer.json',
};

await mkdir(TO, { recursive: true });
for (const [name, path] of Object.entries(FILES)) {
  const file = new URL(name, TO);
  if (await stat(file).catch(() => null)) continue;
  const res = await fetch(`${FROM}/${path}`);
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  // 받다가 끊긴 파일이 다 받은 것으로 보이지 않게 다른 이름으로 쓴 뒤 바꿉니다
  const part = new URL(`${name}.part`, TO);
  await writeFile(part, Buffer.from(await res.arrayBuffer()));
  await rename(part, file);
  console.log(`받음: ${name}`);
}
