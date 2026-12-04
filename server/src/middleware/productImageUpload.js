import multer from "multer";
import { HttpError } from "../http/errors.js";

const MAX_PRODUCT_IMAGE_BYTES = 3 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

const parseImageUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_PRODUCT_IMAGE_BYTES,
    files: 1,
    fields: 1,
    fieldSize: 16 * 1024,
    parts: 2,
  },
  fileFilter(req, file, callback) {
    if (!ALLOWED_IMAGE_TYPES.has(file.mimetype)) {
      callback(new HttpError(415, "Upload a JPEG, PNG, or WebP image."));
      return;
    }
    callback(null, true);
  },
}).single("image");

export function productImageUpload(req, res, next) {
  parseImageUpload(req, res, (error) => {
    if (!error) {
      next();
      return;
    }
    if (error instanceof multer.MulterError) {
      if (error.code === "LIMIT_FILE_SIZE") {
        next(new HttpError(413, "Product images must be 3 MB or smaller."));
        return;
      }
      next(new HttpError(400, "The product image upload is invalid."));
      return;
    }
    next(error);
  });
}
