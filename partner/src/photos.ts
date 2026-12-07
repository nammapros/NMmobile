import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { Platform } from "react-native";
import { ApiError, type PickedFile } from "./api";

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_SIDE = 1600;

/**
 * Takes or picks a photo and shrinks it before upload. Phone cameras take 3–5 MB photos; a 1600 px JPEG is ~300 KB
 * and still sharp enough to read Aadhaar and PAN details. Returns null if cancelled, "too-big" if it cannot be shrunk.
 */
export async function pickImage(fromCamera: boolean, name: string, selfie = false): Promise<PickedFile | null | "too-big"> {
  if (fromCamera && Platform.OS !== "web") {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return null;
  }
  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ["images"], quality: 0.7, allowsEditing: false,
    ...(selfie ? { cameraType: ImagePicker.CameraType.front } : {}),
  };
  const result = fromCamera && Platform.OS !== "web"
    ? await ImagePicker.launchCameraAsync(options)
    : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled || !result.assets?.[0]) return null;
  const a = result.assets[0];
  if (Platform.OS !== "web") {
    try {
      const ctx = ImageManipulator.manipulate(a.uri);
      if (Math.max(a.width, a.height) > MAX_SIDE) ctx.resize(a.width >= a.height ? { width: MAX_SIDE } : { height: MAX_SIDE });
      const image = await ctx.renderAsync();
      const saved = await image.saveAsync({ compress: 0.7, format: SaveFormat.JPEG });
      return { uri: saved.uri, name: `${name}.jpg`, type: "image/jpeg" };
    } catch { /* fall back to the original photo */ }
  }
  if (a.fileSize && a.fileSize > MAX_BYTES) return "too-big";
  const type = a.mimeType === "image/png" ? "image/png" : "image/jpeg";
  return { uri: a.uri, name: `${name}.${type === "image/png" ? "png" : "jpg"}`, type };
}

/** Tries again after a dropped connection or a server hiccup (not after a refusal such as a bad photo). */
export async function withRetry<T>(fn: () => Promise<T>, tries = 3): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await fn();
    } catch (e) {
      const status = e instanceof ApiError ? e.status : 0;
      if (attempt >= tries || (status !== 0 && status < 500)) throw e;
      await new Promise((r) => setTimeout(r, 1500 * attempt));
    }
  }
}

/** Registration documents: the photo slots on the phone and the kind each is stored as on the server. */
export type DocKey = "aadhaar_front" | "aadhaar_back" | "pan" | "address_proof" | "photo" | "bank_passbook";
export type Docs = Partial<Record<DocKey, PickedFile>>;

/** The bank passbook has no kind on the server yet, so it is kept on the phone only. */
export const DOC_KIND: Partial<Record<DocKey, string>> = {
  aadhaar_front: "AADHAAR_FRONT", aadhaar_back: "AADHAAR_BACK", pan: "PAN", address_proof: "ADDRESS", photo: "PROFILE_PHOTO",
};
