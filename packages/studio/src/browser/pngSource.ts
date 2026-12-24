import { PngImage, type NodeDefinition } from "@maduser/aldente/runtime";
export const pngSource: NodeDefinition = {
  schema: {
    category: "Images",
    title: "PNG file",
    inputs: [],
    outputs: [{ id: "image", signal: "GdImage", label: "Image" }],
    layout: [],
    controls: [
      {
        key: "base64",
        label: "PNG bytes · base64",
        kind: "text",
        maxLength: 65536,
        initial: "",
      },
    ],
  },
  execute(c) {
    const raw = c.getString("base64");
    if (!raw) throw Error("Choose a PNG before running");
    return {
      image: new PngImage(Uint8Array.from(atob(raw), (s) => s.charCodeAt(0))),
    };
  },
};
