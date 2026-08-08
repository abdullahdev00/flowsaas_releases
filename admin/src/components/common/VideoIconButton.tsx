import React from 'react';
import { Youtube } from 'lucide-react';
import type { VideoIconButtonProps } from '../../types/video';
import { getVideoById, openVideoInNewTab } from '../../utils/videoHelpers';

export const VideoIconButton: React.FC<VideoIconButtonProps> = ({
  videoId,
  videoUrl,
  title,
  size = 'md',
  variant = 'red',
  showLabel = false,
  className = '',
}) => {
  // Retrieve video details if videoId is provided
  const videoData = videoId ? getVideoById(videoId) : null;
  const targetUrl = videoUrl || videoData?.url || '';
  const displayTitle = title || videoData?.title || 'Tutorial Video';

  if (!targetUrl) {
    return null;
  }

  const sizeClasses = {
    sm: 'p-1.5 text-xs gap-1',
    md: 'p-2 text-sm gap-1.5',
    lg: 'p-2.5 text-base gap-2',
  };

  const iconSizes = {
    sm: 16,
    md: 20,
    lg: 24,
  };

  const variantClasses = {
    red: 'bg-red-600 hover:bg-red-700 active:bg-red-800 text-white shadow-sm hover:shadow transition-all duration-200',
    brand: 'bg-primary hover:opacity-90 active:scale-95 text-white shadow-sm transition-all duration-200',
    subtle: 'bg-red-50 hover:bg-red-100 active:bg-red-200 text-red-600 transition-colors duration-200',
    ghost: 'hover:bg-gray-100 active:bg-gray-200 text-red-600 transition-colors duration-200',
  };

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    openVideoInNewTab(targetUrl);
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      title={`Watch Tutorial on YouTube: ${displayTitle}`}
      className={`inline-flex items-center justify-center rounded-lg font-medium cursor-pointer transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-red-500/50 ${sizeClasses[size]} ${variantClasses[variant]} ${className}`}
    >
      <Youtube size={iconSizes[size]} className="shrink-0 animate-pulse hover:animate-none" />
      {showLabel && <span>{displayTitle}</span>}
    </button>
  );
};
