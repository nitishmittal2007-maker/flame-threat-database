const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');

// Files live on disk (not in the database); only the URL is stored in villains.image_url
const UPLOAD_ROOT = path.join(__dirname, '..', '..', 'uploads');
const VILLAIN_DIR = path.join(UPLOAD_ROOT, 'villains');
const URL_PREFIX = '/uploads/villains/';
const MAX_SIZE = 5 * 1024 * 1024; // 5 MB
fs.mkdirSync(VILLAIN_DIR, { recursive: true });

const EXT = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };

const upload = multer({
  storage: multer.diskStorage({
    destination: VILLAIN_DIR,
    // random name; the extension comes from the MIME type, never from the client's file name
    filename: (_req, file, cb) => cb(null, crypto.randomBytes(16).toString('hex') + EXT[file.mimetype]),
  }),
  limits: { fileSize: MAX_SIZE, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (!EXT[file.mimetype]) {
      const err = new Error('Only JPG, PNG or WEBP images are allowed');
      err.status = 400;
      return cb(err);
    }
    cb(null, true);
  },
});

// Optional single "image" field. Non-multipart (JSON) requests pass straight through.
function villainImage(req, res, next) {
  upload.single('image')(req, res, (err) => {
    if (!err) return next();
    if (err.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: 'Image is too large (max 5 MB)' });
    if (err.code === 'LIMIT_UNEXPECTED_FILE') return res.status(400).json({ error: 'Unexpected file field. Use "image"' });
    if (err.status === 400) return res.status(400).json({ error: err.message });
    next(err);
  });
}

// The MIME type is supplied by the client, so also check the real file signature
function hasImageSignature(filePath) {
  const fd = fs.openSync(filePath, 'r');
  const b = Buffer.alloc(12);
  fs.readSync(fd, b, 0, 12, 0);
  fs.closeSync(fd);
  const jpeg = b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  const png = b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const webp = b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP';
  return jpeg || png || webp;
}

// Delete a file by its stored URL (only inside the villains folder)
function removeImageFile(imageUrl) {
  if (!imageUrl || !imageUrl.startsWith(URL_PREFIX)) return;
  fs.unlink(path.join(VILLAIN_DIR, path.basename(imageUrl)), () => {});
}

// Validate the uploaded file; returns its public URL, or null if none. Throws a 400 error if invalid.
function acceptedImageUrl(file) {
  if (!file) return null;
  if (!hasImageSignature(file.path)) {
    fs.unlink(file.path, () => {});
    const err = new Error('File is not a valid image');
    err.status = 400;
    throw err;
  }
  return URL_PREFIX + file.filename;
}

// Remove a file multer already saved (used when the request is rejected afterwards)
function discardUpload(req) {
  if (req.file) fs.unlink(req.file.path, () => {});
}

module.exports = { villainImage, acceptedImageUrl, removeImageFile, discardUpload, UPLOAD_ROOT };
