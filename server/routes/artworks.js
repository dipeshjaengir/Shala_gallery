import { Router } from 'express';
import multer from 'multer';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import { Artwork } from '../models/Artwork.js';
import { requireAdmin } from '../middleware/auth.js';
import { uploadArtworkStream, deleteArtworkAsset, CLOUDINARY_FOLDER } from '../config/cloudinary.js';

const router = Router();
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const mappingFilePath = path.resolve(__dirname, '../data/cloudinary-artwork-mapping.json');

const ORIGINAL_ARTWORK_ORDER_MAP = {
  // 5 Original Available Paintings
  'memories': 1,
  'rebirth': 2,
  'nostalgia': 3,
  'the-depths': 4,
  'the depths': 4,
  'the-wild': 5,
  'the wild': 5,
  // Arabic Calligraphy (2 authentic pieces)
  'arabic-calligraphy-1': 6,
  'arabic-calligraphy-i': 6,
  'arabic calligraphy i': 6,
  'arabic-calligraphy-2': 7,
  'arabic-calligraphy-ii': 7,
  'arabic calligraphy ii': 7,
  // Previous Commissions - Scenic (9 pieces)
  'commission-1': 8,
  'commission-i': 8,
  'commission i': 8,
  'commission-2': 9,
  'commission-ii': 9,
  'commission ii': 9,
  'commission-3': 10,
  'commission-iii': 10,
  'commission iii': 10,
  'commission-4': 11,
  'commission-iv': 11,
  'commission iv': 11,
  'commission-5': 12,
  'commission-v': 12,
  'commission v': 12,
  'commission-6': 13,
  'commission-vi': 13,
  'commission vi': 13,
  'commission-7': 14,
  'commission-vii': 14,
  'commission vii': 14,
  'commission-8': 15,
  'commission-viii': 15,
  'commission viii': 15,
  'commission-9': 16,
  'commission-ix': 16,
  'commission ix': 16,
  // Previous Commissions - Islamic-Inspired (5 pieces)
  'islamic-commission-1': 17,
  'islamic-commission-i': 17,
  'islamic-inspired-commission-1': 17,
  'islamic-inspired-commission-i': 17,
  'islamic-inspired commission i': 17,
  'islamic-commission-2': 18,
  'islamic-commission-ii': 18,
  'islamic-inspired-commission-2': 18,
  'islamic-inspired-commission-ii': 18,
  'islamic-inspired commission ii': 18,
  'islamic-commission-3': 19,
  'islamic-commission-iii': 19,
  'islamic-inspired-commission-3': 19,
  'islamic-inspired-commission-iii': 19,
  'islamic-inspired commission iii': 19,
  'islamic-commission-4': 20,
  'islamic-commission-iv': 20,
  'islamic-inspired-commission-4': 20,
  'islamic-inspired-commission-iv': 20,
  'islamic-inspired commission iv': 20,
  'islamic-commission-5': 21,
  'islamic-commission-v': 21,
  'islamic-inspired-commission-5': 21,
  'islamic-inspired-commission-v': 21,
  'islamic-inspired commission v': 21,
};

function getOriginalArtworkRank(art) {
  const idKey = (art.id || (art._id ? art._id.toString() : '')).toLowerCase().trim();
  if (ORIGINAL_ARTWORK_ORDER_MAP[idKey] !== undefined) {
    return ORIGINAL_ARTWORK_ORDER_MAP[idKey];
  }
  const titleKey = (art.title || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  if (ORIGINAL_ARTWORK_ORDER_MAP[titleKey] !== undefined) {
    return ORIGINAL_ARTWORK_ORDER_MAP[titleKey];
  }
  const plainTitle = (art.title || '').toLowerCase().trim();
  if (ORIGINAL_ARTWORK_ORDER_MAP[plainTitle] !== undefined) {
    return ORIGINAL_ARTWORK_ORDER_MAP[plainTitle];
  }
  return null;
}

function sortArtworksCanonical(artworks) {
  const newlyAdded = [];
  const originals = [];

  for (const art of artworks) {
    const rank = getOriginalArtworkRank(art);
    if (rank !== null) {
      originals.push({ art, rank });
    } else {
      newlyAdded.push(art);
    }
  }

  // Newly added artwork comes first (newest first)
  newlyAdded.sort((a, b) => {
    const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    if (timeA !== timeB) return timeB - timeA;
    return (a.title || '').localeCompare(b.title || '');
  });

  // Original artworks maintain their exact previous order
  originals.sort((a, b) => a.rank - b.rank);

  return [...newlyAdded, ...originals.map((item) => item.art)];
}

const getFallbackArtworks = () => {
  if (fs.existsSync(mappingFilePath)) {
    try {
      const mapping = JSON.parse(fs.readFileSync(mappingFilePath, 'utf8'));
      return Object.values(mapping)
        .filter((item) => item.category !== 'Artist Photography')
        .map((item, index) => ({
          _id: item.id,
          id: item.id,
          title: item.title,
          category: item.category,
          medium: item.medium || 'Fine Art',
          dimensions: item.dimensions || '',
          price: item.price || null,
          framing: item.framing || 'Unframed',
          status: item.status || 'available',
          year: new Date().getFullYear().toString(),
          description: item.description || '',
          aspectRatio: item.aspectRatio || 'portrait',
          featured: Boolean(item.featured),
          order: index + 1,
          imageSrc: item.secure_url,
          cloudinaryPublicId: item.public_id,
          images: [
            {
              url: item.secure_url,
              publicId: item.public_id || null,
              isPrimary: true,
              order: 0,
            },
          ],
          commissionSubtype: item.commissionSubtype || null,
        }));
    } catch (e) {
      return [];
    }
  }
  return [];
};

// Configure Multer for secure memory buffer uploads
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 15 * 1024 * 1024, // 15MB per image
    files: 15,
  },
  fileFilter: (req, file, cb) => {
    const allowedMimeTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (allowedMimeTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid image format. Allowed formats: JPEG, PNG, WebP.'));
    }
  },
});

const handleUploadMiddleware = (middleware) => (req, res, next) => {
  middleware(req, res, (err) => {
    if (err) {
      return res.status(400).json({
        status: 'error',
        message: err.message || 'Image upload validation failed.',
      });
    }
    next();
  });
};

const uploadSingleImage = handleUploadMiddleware(upload.single('image'));
const uploadArtworkImages = handleUploadMiddleware(
  upload.fields([
    { name: 'images', maxCount: 15 },
    { name: 'image', maxCount: 1 },
  ])
);

const isValidCloudinaryAsset = (url, publicId) => {
  if (!url || typeof url !== 'string') return false;
  const trimmedUrl = url.trim();
  if (!trimmedUrl.startsWith('https://res.cloudinary.com/')) return false;
  if (publicId && typeof publicId === 'string') {
    if (!publicId.trim().startsWith(`${CLOUDINARY_FOLDER}/`)) return false;
  }
  return true;
};

const normalizeImagesArray = (rawImages) => {
  if (!Array.isArray(rawImages) || rawImages.length === 0) return null;

  let primaryAssigned = false;
  const normalized = rawImages
    .filter((img) => img && typeof img.url === 'string' && img.url.trim())
    .map((img, idx) => {
      const wantsPrimary = Boolean(img.isPrimary) && !primaryAssigned;
      if (wantsPrimary) primaryAssigned = true;
      return {
        url: img.url.trim(),
        publicId: img.publicId && typeof img.publicId === 'string' ? img.publicId.trim() : null,
        isPrimary: wantsPrimary,
        order: idx,
      };
    });

  if (normalized.length === 0) return null;
  if (!primaryAssigned) {
    normalized[0].isPrimary = true;
  }

  const primaryImage = normalized.find((img) => img.isPrimary) || normalized[0];
  return { normalizedImages: normalized, primaryImage };
};

const getExistingArtworkImages = (artwork) => {
  if (Array.isArray(artwork.images) && artwork.images.length > 0) {
    return artwork.images.map((img, idx) => ({
      url: img.url,
      publicId: img.publicId || null,
      isPrimary: Boolean(img.isPrimary),
      order: typeof img.order === 'number' ? img.order : idx,
    }));
  }
  if (artwork.imageSrc) {
    return [
      {
        url: artwork.imageSrc,
        publicId: artwork.cloudinaryPublicId || null,
        isPrimary: true,
        order: 0,
      },
    ];
  }
  return [];
};

// GET /api/artworks - Public: Retrieve all artworks
router.get('/', async (req, res) => {
  try {
    if (mongoose.connection.readyState === 1) {
      const artworks = await Artwork.find();
      if (artworks && artworks.length > 0) {
        const sorted = sortArtworksCanonical(artworks);
        return res.json({
          status: 'ok',
          count: sorted.length,
          data: sorted,
        });
      }
    }
    const fallbacks = getFallbackArtworks();
    const sortedFallbacks = sortArtworksCanonical(fallbacks);
    res.json({
      status: 'ok',
      count: sortedFallbacks.length,
      data: sortedFallbacks,
    });
  } catch (error) {
    const fallbacks = getFallbackArtworks();
    const sortedFallbacks = sortArtworksCanonical(fallbacks);
    res.json({
      status: 'ok',
      count: sortedFallbacks.length,
      data: sortedFallbacks,
    });
  }
});

// GET /api/artworks/:id - Public: Retrieve single artwork
router.get('/:id', async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ status: 'error', message: 'Invalid artwork identifier.' });
  }

  try {
    const artwork = await Artwork.findById(req.params.id);
    if (!artwork) {
      return res.status(404).json({ status: 'error', message: 'Artwork not found.' });
    }
    res.json({ status: 'ok', data: artwork });
  } catch (error) {
    res.status(500).json({ status: 'error', message: 'Failed to retrieve artwork.' });
  }
});

// POST /api/artworks/upload-image - Protected (Admin): Upload a single artwork image to Cloudinary
router.post('/upload-image', requireAdmin, uploadSingleImage, async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ status: 'error', message: 'No image file provided.' });
    }
    const label = typeof req.body?.title === 'string' && req.body.title.trim() ? req.body.title.trim() : 'artwork';
    const uploadResult = await uploadArtworkStream(req.file.buffer, label);

    res.status(201).json({
      status: 'ok',
      data: {
        url: uploadResult.secure_url,
        publicId: uploadResult.public_id,
        width: uploadResult.width,
        height: uploadResult.height,
        format: uploadResult.format,
      },
    });
  } catch (error) {
    console.error('[Artwork Image Upload Error]', error.message);
    res.status(500).json({ status: 'error', message: error.message || 'Failed to upload image.' });
  }
});

// POST /api/artworks - Protected (Admin): Create artwork with single or multiple Cloudinary uploads
router.post('/', requireAdmin, uploadArtworkImages, async (req, res) => {
  const newlyUploadedPublicIds = [];
  try {
    const {
      title,
      category,
      medium,
      dimensions,
      price,
      framing,
      status,
      year,
      description,
      aspectRatio,
      featured,
      commissionSubtype,
    } = req.body;

    if (!title || typeof title !== 'string' || !title.trim()) {
      return res.status(400).json({ status: 'error', message: 'Title is required.' });
    }

    if (!category || typeof category !== 'string' || !category.trim()) {
      return res.status(400).json({ status: 'error', message: 'Category is required.' });
    }

    const validCategories = ['Landscape & Realism', 'Abstract Art', 'Arabic Calligraphy', 'Previous Commissions'];
    if (!validCategories.includes(category.trim())) {
      return res.status(400).json({ status: 'error', message: 'Invalid artwork category.' });
    }

    let finalImages = [];

    // 1. Check if pre-uploaded images JSON array was submitted
    if (req.body.images) {
      let parsedImages = req.body.images;
      if (typeof parsedImages === 'string') {
        try {
          parsedImages = JSON.parse(parsedImages);
        } catch {
          return res.status(400).json({ status: 'error', message: 'Invalid images payload format.' });
        }
      }
      if (Array.isArray(parsedImages)) {
        for (const item of parsedImages) {
          if (!isValidCloudinaryAsset(item?.url, item?.publicId)) {
            return res.status(400).json({ status: 'error', message: 'Invalid image asset reference.' });
          }
        }
        finalImages = parsedImages;
      }
    }

    // 2. Handle direct multipart file uploads ('images' and/or legacy 'image')
    const uploadedFiles = [
      ...(req.files?.images || []),
      ...(req.files?.image || []),
    ];

    if (uploadedFiles.length > 0) {
      const primaryIndexRaw = Number(req.body.primaryIndex);
      const primaryIndex = !isNaN(primaryIndexRaw) && primaryIndexRaw >= 0 && primaryIndexRaw < uploadedFiles.length
        ? primaryIndexRaw
        : 0;

      const uploadedResults = [];
      for (const file of uploadedFiles) {
        const result = await uploadArtworkStream(file.buffer, title.trim());
        newlyUploadedPublicIds.push(result.public_id);
        uploadedResults.push(result);
      }

      const multipartImages = uploadedResults.map((result, idx) => ({
        url: result.secure_url,
        publicId: result.public_id,
        isPrimary: finalImages.length === 0 && idx === primaryIndex,
        order: finalImages.length + idx,
      }));

      finalImages = [...finalImages, ...multipartImages];
    }

    // 3. Fallback to legacy single imageSrc field
    if (finalImages.length === 0 && typeof req.body.imageSrc === 'string' && req.body.imageSrc.trim()) {
      finalImages = [
        {
          url: req.body.imageSrc.trim(),
          publicId: null,
          isPrimary: true,
          order: 0,
        },
      ];
    }

    const normalizedResult = normalizeImagesArray(finalImages);
    if (!normalizedResult) {
      return res.status(400).json({
        status: 'error',
        message: 'Please choose at least one image file for this artwork.',
      });
    }

    const { normalizedImages, primaryImage } = normalizedResult;

    let orderNum = Number(req.body.order);
    if (isNaN(orderNum) || orderNum <= 0) {
      // Newly added artwork defaults to order 0 so it comes first
      orderNum = 0;
    }

    const validAspectRatios = ['landscape', 'portrait', 'square', 'tall'];
    const validStatuses = ['available', 'sold', 'commissioned', 'private_collection'];

    const artwork = await Artwork.create({
      title: title.trim(),
      category: category.trim(),
      medium: (typeof medium === 'string' ? medium : '').trim(),
      dimensions: (typeof dimensions === 'string' ? dimensions : '').trim(),
      price: price && typeof price === 'string' ? price.trim() : null,
      framing: (typeof framing === 'string' ? framing : 'Unframed').trim(),
      status: validStatuses.includes(status) ? status : 'available',
      year: year && typeof year === 'string' ? year.trim() : new Date().getFullYear().toString(),
      description: (typeof description === 'string' ? description : '').trim(),
      aspectRatio: validAspectRatios.includes(aspectRatio) ? aspectRatio : 'portrait',
      featured: featured === true || featured === 'true',
      order: orderNum,
      imageSrc: primaryImage.url,
      cloudinaryPublicId: primaryImage.publicId || null,
      images: normalizedImages,
      commissionSubtype: commissionSubtype && typeof commissionSubtype === 'string' ? commissionSubtype.trim() : null,
    });

    console.log(`[Artworks] Created artwork record: ${artwork.title} (ID: ${artwork._id}, images: ${normalizedImages.length})`);

    res.status(201).json({
      status: 'ok',
      message: 'Artwork created successfully.',
      data: artwork,
    });
  } catch (error) {
    // Clean up any newly uploaded Cloudinary assets if creation failed
    for (const pubId of newlyUploadedPublicIds) {
      await deleteArtworkAsset(pubId);
    }
    console.error('[Artwork Creation Error]', error.message);
    res.status(500).json({ status: 'error', message: error.message || 'Failed to create artwork.' });
  }
});

// PUT /api/artworks/:id - Protected (Admin): Update artwork and manage multi-image gallery
router.put('/:id', requireAdmin, uploadArtworkImages, async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ status: 'error', message: 'Invalid artwork identifier.' });
  }

  const newlyUploadedPublicIds = [];

  try {
    const artwork = await Artwork.findById(req.params.id);
    if (!artwork) {
      return res.status(404).json({ status: 'error', message: 'Artwork not found.' });
    }

    const {
      title,
      category,
      medium,
      dimensions,
      price,
      framing,
      status,
      year,
      description,
      aspectRatio,
      featured,
      order,
      commissionSubtype,
    } = req.body;

    const validCategories = ['Landscape & Realism', 'Abstract Art', 'Arabic Calligraphy', 'Previous Commissions'];
    const validAspectRatios = ['landscape', 'portrait', 'square', 'tall'];
    const validStatuses = ['available', 'sold', 'commissioned', 'private_collection'];

    // Whitelisted updates
    if (typeof title === 'string' && title.trim()) {
      artwork.title = title.trim();
    }
    if (typeof category === 'string' && validCategories.includes(category.trim())) {
      artwork.category = category.trim();
    }
    if (typeof medium === 'string') {
      artwork.medium = medium.trim();
    }
    if (typeof dimensions === 'string') {
      artwork.dimensions = dimensions.trim();
    }
    if (price !== undefined) {
      artwork.price = typeof price === 'string' && price.trim() ? price.trim() : null;
    }
    if (typeof framing === 'string') {
      artwork.framing = framing.trim();
    }
    if (typeof status === 'string' && validStatuses.includes(status)) {
      artwork.status = status;
    }
    if (typeof year === 'string') {
      artwork.year = year.trim();
    }
    if (typeof description === 'string') {
      artwork.description = description.trim();
    }
    if (typeof aspectRatio === 'string' && validAspectRatios.includes(aspectRatio)) {
      artwork.aspectRatio = aspectRatio;
    }
    if (featured !== undefined) {
      artwork.featured = featured === true || featured === 'true';
    }
    if (order !== undefined) {
      const parsedOrder = Number(order);
      if (!isNaN(parsedOrder) && parsedOrder >= 0) {
        artwork.order = parsedOrder;
      }
    }
    if (commissionSubtype !== undefined) {
      artwork.commissionSubtype = typeof commissionSubtype === 'string' && commissionSubtype.trim() ? commissionSubtype.trim() : null;
    }

    const existingImages = getExistingArtworkImages(artwork);
    const existingUrlsSet = new Set(existingImages.map((img) => img.url));

    let nextImages = null;

    // 1. If explicit images array is provided (pre-uploaded + kept/reordered existing images)
    if (req.body.images !== undefined) {
      let parsedImages = req.body.images;
      if (typeof parsedImages === 'string') {
        try {
          parsedImages = JSON.parse(parsedImages);
        } catch {
          return res.status(400).json({ status: 'error', message: 'Invalid images payload format.' });
        }
      }

      if (!Array.isArray(parsedImages)) {
        return res.status(400).json({ status: 'error', message: 'Images must be an array.' });
      }

      for (const item of parsedImages) {
        const url = typeof item?.url === 'string' ? item.url.trim() : '';
        const publicId = typeof item?.publicId === 'string' ? item.publicId.trim() : null;
        if (!url) {
          return res.status(400).json({ status: 'error', message: 'Each image must include a valid URL.' });
        }
        // Only allow URLs already on this artwork OR valid Cloudinary assets in the configured folder
        if (!existingUrlsSet.has(url) && !isValidCloudinaryAsset(url, publicId)) {
          return res.status(400).json({ status: 'error', message: 'Invalid image asset reference.' });
        }
      }

      nextImages = parsedImages;
    }

    // 2. Handle direct multipart uploads if attached
    const newMultipartFiles = req.files?.images || [];
    const legacySingleFile = req.files?.image?.[0] || null;

    if (newMultipartFiles.length > 0) {
      const baseList = nextImages !== null ? nextImages : [...existingImages];
      for (const file of newMultipartFiles) {
        const uploadResult = await uploadArtworkStream(file.buffer, artwork.title);
        newlyUploadedPublicIds.push(uploadResult.public_id);
        baseList.push({
          url: uploadResult.secure_url,
          publicId: uploadResult.public_id,
          isPrimary: baseList.length === 0,
          order: baseList.length,
        });
      }
      nextImages = baseList;
    } else if (legacySingleFile) {
      const uploadResult = await uploadArtworkStream(legacySingleFile.buffer, artwork.title);
      newlyUploadedPublicIds.push(uploadResult.public_id);
      const baseList = nextImages !== null ? nextImages : [...existingImages];
      // Replace primary image while preserving additional gallery images
      const nonPrimary = baseList.filter((img) => !img.isPrimary);
      nextImages = [
        {
          url: uploadResult.secure_url,
          publicId: uploadResult.public_id,
          isPrimary: true,
          order: 0,
        },
        ...nonPrimary,
      ];
    }

    let removedPublicIds = [];

    if (nextImages !== null) {
      const normalizedResult = normalizeImagesArray(nextImages);
      if (!normalizedResult) {
        for (const pubId of newlyUploadedPublicIds) {
          await deleteArtworkAsset(pubId);
        }
        return res.status(400).json({
          status: 'error',
          message: 'Artwork must have at least one image.',
        });
      }

      const { normalizedImages, primaryImage } = normalizedResult;
      const retainedPublicIds = new Set(
        normalizedImages.map((img) => img.publicId).filter(Boolean)
      );

      removedPublicIds = existingImages
        .map((img) => img.publicId)
        .filter((pubId) => pubId && !retainedPublicIds.has(pubId));

      artwork.images = normalizedImages;
      artwork.imageSrc = primaryImage.url;
      artwork.cloudinaryPublicId = primaryImage.publicId || null;
    }

    await artwork.save();

    // Clean up removed Cloudinary assets only after DB save succeeds
    for (const oldPubId of removedPublicIds) {
      await deleteArtworkAsset(oldPubId);
    }

    console.log(`[Artworks] Updated artwork record: ${artwork.title} (images: ${artwork.images?.length || 1})`);

    res.json({
      status: 'ok',
      message: 'Artwork updated successfully.',
      data: artwork,
    });
  } catch (error) {
    for (const pubId of newlyUploadedPublicIds) {
      await deleteArtworkAsset(pubId);
    }
    console.error('[Artwork Update Error]', error.message);
    res.status(500).json({ status: 'error', message: error.message || 'Failed to update artwork.' });
  }
});

// DELETE /api/artworks/:id - Protected (Admin): Delete artwork and all associated Cloudinary assets
router.delete('/:id', requireAdmin, async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ status: 'error', message: 'Invalid artwork identifier.' });
  }

  try {
    const artwork = await Artwork.findById(req.params.id);
    if (!artwork) {
      return res.status(404).json({ status: 'error', message: 'Artwork not found.' });
    }

    // Safely delete all associated Cloudinary images
    const publicIdsToDelete = new Set();
    if (artwork.cloudinaryPublicId) {
      publicIdsToDelete.add(artwork.cloudinaryPublicId);
    }
    if (Array.isArray(artwork.images)) {
      for (const img of artwork.images) {
        if (img?.publicId) {
          publicIdsToDelete.add(img.publicId);
        }
      }
    }

    for (const pubId of publicIdsToDelete) {
      await deleteArtworkAsset(pubId);
    }

    await Artwork.findByIdAndDelete(req.params.id);
    console.log(`[Artworks] Deleted artwork record: ${artwork.title}`);

    res.json({
      status: 'ok',
      message: 'Artwork and associated assets deleted successfully.',
    });
  } catch (error) {
    console.error('[Artwork Deletion Error]', error.message);
    res.status(500).json({ status: 'error', message: 'Failed to delete artwork.' });
  }
});

export default router;
