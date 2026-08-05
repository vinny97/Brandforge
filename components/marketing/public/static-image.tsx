import Image, { type ImageProps } from "next/image";

type StaticImageProps = Omit<ImageProps, "loader" | "unoptimized"> & {
  /** When true, browser may deprioritise the request (default: true unless priority). */
  lazy?: boolean;
};

/**
 * Marketing / public static images from `/public`.
 *
 * Always bypasses `/_next/image` (Sharp). On free Render that pipeline
 * competes with the app for CPU/RAM and is the main cause of slow landings.
 * Assets should already be sized + webp-compressed on disk.
 */
export function StaticImage({
  lazy,
  priority,
  loading,
  alt,
  ...props
}: StaticImageProps) {
  const isPriority = Boolean(priority);
  const shouldLazy = lazy ?? !isPriority;

  return (
    <Image
      {...props}
      alt={alt}
      unoptimized
      priority={isPriority}
      loading={loading ?? (shouldLazy ? "lazy" : undefined)}
      decoding="async"
    />
  );
}
