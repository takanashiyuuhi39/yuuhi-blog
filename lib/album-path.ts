export const albumSlug = /^[\p{L}\p{N}_-]+$/u;

export function albumPath(slug: string) {
  return "/albums/" + encodeURIComponent(slug);
}

export function decodeAlbumSlug(segment: string) {
  try {
    const slug = decodeURIComponent(segment);
    return slug.length <= 100 && albumSlug.test(slug) ? slug : null;
  } catch {
    return null;
  }
}
