// Tetapan muat naik gambar produk menggunakan multer.
// Fail disimpan dalam folder uploads/products dengan nama unik.
// import multer from "multer";
// import path from "path";

// const storage = multer.diskStorage({
//   destination: (_req, _file, cb) => {
//     cb(null, "uploads/products");
//   },

//   filename: (_req, file, cb) => {
//     const extension = path.extname(file.originalname);

//     const filename = `${Date.now()}-${Math.round(
//       Math.random() * 1e9
//     )}${extension}`;

//     cb(null, filename);
//   },
// });

// export const uploadProductImage = multer({
//   storage,
// });

import multer from "multer";
import path from "path";

// Tentukan folder simpanan dan nama fail (masa + nombor rawak) supaya tiada nama bertindih.
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, "uploads/products");
  },

  filename: (_req, file, cb) => {
    const extension = path.extname(file.originalname);

    const filename = `${Date.now()}-${Math.round(
      Math.random() * 1e9
    )}${extension}`;

    cb(null, filename);
  },
});

// Tapis jenis fail: hanya gambar (JPEG, PNG, WebP ...) dibenarkan.
const fileFilter: multer.Options["fileFilter"] = (
  _req,
  file,
  cb
) => {
  const allowedTypes = [
    "image/jpeg",
    "image/png",
    "image/webp",
  ];

  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error("Only JPG, PNG and WebP images are allowed"));
  }
};

// Middleware muat naik yang digunakan oleh route produk (had saiz + penapis jenis fail).
export const uploadProductImage = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024,
  },
});