// Old image posts sometimes used “无” to satisfy the former required field.
// Leave the stored content intact and suppress only that standalone placeholder.
export function momentText({
  body,
  images,
}: {
  body: string;
  images: string[];
}) {
  const text = body.trim();
  return images.length && text === "无" ? "" : text;
}
