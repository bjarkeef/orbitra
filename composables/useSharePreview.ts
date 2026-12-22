/** Absolute URL of the default link-preview image (1280x640, `public/social-preview.jpg`). */
export function useSharePreviewImage(): string {
  const { siteUrl } = useRuntimeConfig().public
  return new URL('/social-preview.jpg', siteUrl).href
}
