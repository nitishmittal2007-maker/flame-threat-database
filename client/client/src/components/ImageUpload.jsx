import { useEffect, useRef, useState } from 'react';
import { ImagePlus, RefreshCw, Trash2, UploadCloud } from 'lucide-react';
import { villainImageUrl, validateImageFile, MAX_IMAGE_MB } from '../lib/image';

// Optional image picker with preview, change and remove.
//  file / onFile        -> newly chosen File (or null)
//  current              -> existing villain (edit mode) so its saved image can be shown
//  removed / onRemoved  -> user chose to delete the saved image (edit mode)
export default function ImageUpload({ file, onFile, current, removed = false, onRemoved, disabled }) {
  const input = useRef(null);
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState('');
  const [drag, setDrag] = useState(false);

  useEffect(() => {
    if (!file) { setPreview(null); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const hasSaved = !!current?.image_url && !removed;
  const shown = preview || (hasSaved ? villainImageUrl(current) : null);

  const pick = (f) => {
    if (!f) return;
    const msg = validateImageFile(f);
    setError(msg);
    if (msg) return;
    onFile(f);
    onRemoved?.(false);
  };
  const remove = () => {
    setError('');
    if (file) onFile(null);       // discard the new selection (saved image, if any, shows again)
    else onRemoved?.(true);       // delete the saved image
  };

  return (
    <div>
      <label className="label">Upload Villain Image <span className="font-normal normal-case tracking-normal text-stone-500">(optional)</span></label>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" disabled={disabled}
        onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />

      {shown ? (
        <div className="flex items-center gap-4 rounded-lg border border-ink-600 bg-ink-800/60 p-3">
          <img src={shown} alt="Selected villain preview" className="aspect-[4/5] w-24 shrink-0 rounded-lg object-cover object-top ring-1 ring-flame-500/30" />
          <div className="min-w-0 flex-1 space-y-2">
            <p className="truncate text-sm font-medium text-stone-200">{file ? file.name : 'Current image'}</p>
            {file && <p className="text-xs text-stone-500">{(file.size / 1024).toFixed(0)} KB · ready to upload</p>}
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn-ghost !px-3 !py-1.5 text-xs" onClick={() => input.current?.click()} disabled={disabled}><RefreshCw size={13} /> Change</button>
              <button type="button" className="btn-danger !px-3 !py-1.5 text-xs" onClick={remove} disabled={disabled}><Trash2 size={13} /> Remove</button>
            </div>
          </div>
        </div>
      ) : (
        <button
          type="button"
          disabled={disabled}
          onClick={() => input.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); pick(e.dataTransfer.files?.[0]); }}
          className={`flex w-full flex-col items-center gap-1.5 rounded-lg border-2 border-dashed px-4 py-6 text-center transition ${drag ? 'border-flame-500 bg-flame-500/10' : 'border-ink-600 hover:border-flame-500/60 hover:bg-ink-800/60'}`}
        >
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-flame-500/15 text-flame-400">{drag ? <UploadCloud size={22} /> : <ImagePlus size={22} />}</span>
          <span className="text-sm font-semibold text-stone-200">Upload Image</span>
          <span className="text-xs text-stone-500">Click or drag a file here · JPG, PNG or WEBP · max {MAX_IMAGE_MB} MB</span>
          {removed && <span className="text-xs text-amber-400">Saved image will be removed. A default portrait will be shown.</span>}
          {!removed && <span className="text-xs text-stone-600">No image? A themed default portrait is assigned automatically.</span>}
        </button>
      )}
      {error && <p className="mt-1 text-xs text-red-400" role="alert">{error}</p>}
    </div>
  );
}
