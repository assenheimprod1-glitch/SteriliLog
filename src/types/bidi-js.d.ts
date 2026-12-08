declare module "bidi-js" {
  interface Embeddings { levels: Uint8Array; paragraphs: { start: number; end: number; level: number }[] }
  export default function bidiFactory(): {
    getEmbeddingLevels(text: string, direction?: "ltr" | "rtl"): Embeddings;
    getReorderedString(text: string, levels: Embeddings): string;
  };
}
