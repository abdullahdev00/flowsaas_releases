import videoData from '../data/videoLinks.json';
import type { VideoItem } from '../types/video';

export const videoList: VideoItem[] = videoData as VideoItem[];

/**
 * Find a video item by its ID
 */
export function getVideoById(id: string): VideoItem | undefined {
  return videoList.find((v) => v.id === id);
}

/**
 * Extract YouTube Video ID from any YouTube URL format (watch, shorts, embed, youtu.be)
 */
export function getYouTubeVideoId(url: string): string | null {
  if (!url) return null;

  if (url.includes('youtu.be/')) {
    return url.split('youtu.be/')[1]?.split('?')[0]?.split('&')[0] || null;
  }

  if (url.includes('youtube.com/embed/')) {
    return url.split('youtube.com/embed/')[1]?.split('?')[0]?.split('&')[0] || null;
  }

  if (url.includes('youtube.com/shorts/')) {
    return url.split('youtube.com/shorts/')[1]?.split('?')[0]?.split('&')[0] || null;
  }

  if (url.includes('youtube.com/watch')) {
    const match = url.match(/[?&]v=([^&]+)/);
    return match ? match[1] : null;
  }

  return null;
}

/**
 * Get YouTube Embeddable URL (for iframe inside modal)
 */
export function getEmbedUrl(url: string): string {
  if (!url) return '';
  const videoId = getYouTubeVideoId(url);
  return videoId ? `https://www.youtube.com/embed/${videoId}?autoplay=1&rel=0` : url;
}

/**
 * Get YouTube Watch URL (for opening directly in external browser tab without Error 153)
 */
export function getYouTubeWatchUrl(url: string): string {
  if (!url) return '';
  const videoId = getYouTubeVideoId(url);
  return videoId ? `https://www.youtube.com/watch?v=${videoId}` : url;
}

/**
 * Open video link directly in a new tab using standard watch URL
 */
export function openVideoInNewTab(url: string): void {
  if (url) {
    const watchUrl = getYouTubeWatchUrl(url);
    window.open(watchUrl, '_blank', 'noopener,noreferrer');
  }
}
