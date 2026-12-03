import { useEffect, useRef, useState } from 'react';
import { defaultImage, villainImageUrl } from '../lib/image';

// Shows the villain's uploaded image, or a consistent themed default.
// Never shows a broken icon: if the file fails to load it falls back to the default.
export default function VillainImage({ villain, ratio = 'aspect-[4/5]', rounded = 'rounded-xl', className = '', ring = true }) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const imgRef = useRef(null);
  const url = villainImageUrl(villain);
  const src = failed ? defaultImage(villain?.id) : url;

  useEffect(() => {
    setFailed(false);
  }, [url]);

  useEffect(() => {
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      setLoaded(true);
    } else {
      setLoaded(false);
    }
  }, [src]);

  return (
    <div className={`relative shrink-0 overflow-hidden bg-ink-800 ${ratio} ${rounded} ${ring ? 'ring-1 ring-flame-500/30' : ''} ${className}`}>
      {!loaded && <div className="absolute inset-0 animate-pulse bg-ink-700" />}
      <img
        ref={imgRef}
        key={src}
        src={src}
        alt={villain?.name ? `Portrait of ${villain.name}` : 'Villain portrait'}
        decoding="async"
        onLoad={() => setLoaded(true)}
        onError={() => {
          if (!failed) setFailed(true);
          else setLoaded(true);
        }}
        className={`h-full w-full object-cover object-top transition-opacity duration-200 ${loaded ? 'opacity-100' : 'opacity-0'}`}
      />
    </div>
  );
}
