import React, { useState } from "react";
import { Image, type ImageProps, StyleSheet } from "react-native";
import { getBundledServiceImage, getServiceImage } from "../assets";
import type { Service } from "../types";

interface ServiceImageProps {
  service: Service;
  variant?: "list" | "popup";
  style: ImageProps["style"];
  resizeMode?: ImageProps["resizeMode"];
}

export function ServiceImage({ service, variant = "list", style, resizeMode = "cover" }: ServiceImageProps) {
  const source = getServiceImage(service, variant);
  const fallback = getBundledServiceImage(service);
  const uri = typeof source === "object" && source !== null && "uri" in source ? source.uri : undefined;
  const [loadedUri, setLoadedUri] = useState<string | undefined>();

  if (!uri) {
    return <Image source={source} style={style} resizeMode={resizeMode} fadeDuration={0} />;
  }

  return (
    <>
      <Image source={fallback} style={style} resizeMode={resizeMode} fadeDuration={0} />
      <Image
        source={source}
        style={[style, StyleSheet.absoluteFill, { opacity: loadedUri === uri ? 1 : 0 }]}
        resizeMode={resizeMode}
        fadeDuration={0}
        onLoad={() => setLoadedUri(uri)}
      />
    </>
  );
}
