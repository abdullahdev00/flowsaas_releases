export interface VideoItem {
  id: string;
  title: string;
  url: string;
  description?: string;
  category?: string;
}

export interface VideoIconButtonProps {
  videoId?: string;
  videoUrl?: string;
  title?: string;
  size?: 'sm' | 'md' | 'lg';
  variant?: 'red' | 'brand' | 'subtle' | 'ghost';
  showLabel?: boolean;
  className?: string;
}