interface RyvenMarkProps {
  size: number;
  className?: string;
  alt?: string;
}

export function RyvenMark({ size, className, alt = '' }: RyvenMarkProps) {
  return <img src={`${import.meta.env.BASE_URL}ryven-mark.png`} width={size} height={size} className={className} alt={alt} />;
}
