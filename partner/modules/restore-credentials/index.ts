import { requireOptionalNativeModule } from "expo";

/** Android-only native module (see android/…/RestoreCredentialsModule.kt). Null on iOS, web and Expo Go. */
export type RestoreCredentialsNative = {
  isSupported(): boolean;
  getMarker(): string | null;
  setMarker(credentialId: string | null): void;
  create(requestJson: string): Promise<string>;
  get(requestJson: string): Promise<string | null>;
  clear(): Promise<void>;
};

export default requireOptionalNativeModule<RestoreCredentialsNative>("RestoreCredentials");
