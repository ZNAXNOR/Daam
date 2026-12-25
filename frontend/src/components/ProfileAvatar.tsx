export interface ProfileAvatarProps {
  avatarDataUrl?: string;
  initials: string;
  bgColor: string;
  alt?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  imgId?: string;
  initialsId?: string;
}

const SIZE_CLASSES: Record<NonNullable<ProfileAvatarProps['size']>, string> = {
  sm: 'w-10 h-10 text-[12px]',
  md: 'w-14 h-14 text-[18px]',
  lg: 'w-16 h-16 text-[20px]',
  xl: 'w-20 h-20 text-[24px]',
};

/**
 * Circular user avatar rendering an uploaded photo or preset initials badge.
 * Uses `<span>` so it can sit cleanly inside `<Link>` or `<button>` triggers.
 */
export function ProfileAvatar({
  avatarDataUrl,
  initials,
  bgColor,
  alt = 'Profile avatar',
  size = 'lg',
  className = '',
  imgId,
  initialsId,
}: ProfileAvatarProps) {
  return (
    <span
      style={{ backgroundColor: bgColor }}
      className={`rounded-full text-white font-semibold flex items-center justify-center overflow-hidden ${SIZE_CLASSES[size]} ${className}`.trim()}
    >
      {avatarDataUrl ? (
        <img
          id={imgId}
          src={avatarDataUrl}
          alt={alt}
          className="w-full h-full object-cover"
        />
      ) : (
        <span id={initialsId}>{initials}</span>
      )}
    </span>
  );
}
