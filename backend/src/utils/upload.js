const path = require('path');
const fs = require('fs');
const multer = require('multer');

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function createUploader({ subdir }) {
  const uploadRoot = path.resolve(process.cwd(), process.env.UPLOAD_DIR || 'src/uploads');
  const dest = path.join(uploadRoot, subdir);
  ensureDir(dest);

  const storage = multer.diskStorage({
    destination(req, file, cb) {
      cb(null, dest);
    },
    filename(req, file, cb) {
      const safeBase = path
        .basename(file.originalname)
        .replace(/[^\w.\-]+/g, '_')
        .slice(0, 120);
      const unique = `${Date.now()}_${Math.round(Math.random() * 1e9)}`;
      cb(null, `${unique}_${safeBase}`);
    },
  });

  return multer({ storage });
}

module.exports = { createUploader };

