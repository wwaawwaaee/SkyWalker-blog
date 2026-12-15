import { getImage } from 'astro:assets';
import type { ImageMetadata } from 'astro';

const localImages = import.meta.glob<ImageMetadata>(
  '../../public/img/**/*.{png,jpg,jpeg,webp}',
  { import: 'default' },
);

export async function previewCover(cover = '') {
  const load = localImages['../../public' + cover];
  if (!load) return cover;
  const src = await load();
  const width = Math.min(src.width, 800);
  return (await getImage({ src, width, format: 'webp', quality: 80 })).src;
}
