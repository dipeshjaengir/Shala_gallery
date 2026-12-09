import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, ChevronLeft, ChevronRight, MessageSquare } from 'lucide-react';
import { ArtworkWithAsset, ARTWORKS_DATA } from '../data/artworks';
import { useArtworks } from '../context/ArtworksContext';

interface ArtworkModalProps {
  artwork: ArtworkWithAsset | null;
  artworkList?: ArtworkWithAsset[];
  onClose: () => void;
  onInquire: (artwork: ArtworkWithAsset) => void;
  onSelectArtwork?: (artwork: ArtworkWithAsset) => void;
}

export const ArtworkModal: React.FC<ArtworkModalProps> = ({
  artwork,
  artworkList: propArtworkList,
  onClose,
  onInquire,
  onSelectArtwork,
}) => {
  const { artworks: contextArtworks } = useArtworks();
  const artworkList = propArtworkList || (contextArtworks && contextArtworks.length > 0 ? contextArtworks : ARTWORKS_DATA);
  const currentIndex = artwork
    ? artworkList.findIndex((a) => (a.id && artwork.id && a.id === artwork.id) || a.title === artwork.title)
    : -1;

  const galleryImages = useMemo(() => {
    if (!artwork) return [];
    if (Array.isArray(artwork.images) && artwork.images.length > 0) {
      const valid = artwork.images.filter((img) => img && img.url);
      if (valid.length > 0) return valid;
    }
    return artwork.imageSrc ? [{ url: artwork.imageSrc, isPrimary: true }] : [];
  }, [artwork]);

  const initialImageIndex = useMemo(() => {
    const idx = galleryImages.findIndex((img) => img.isPrimary);
    return idx >= 0 ? idx : 0;
  }, [galleryImages]);

  const [activeImageIndex, setActiveImageIndex] = useState<number>(0);

  useEffect(() => {
    setActiveImageIndex(initialImageIndex);
  }, [artwork?.id, artwork?.title, initialImageIndex]);

  const activeImageUrl = galleryImages[activeImageIndex]?.url || artwork?.imageSrc || '';

  const handlePrevImage = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (galleryImages.length <= 1) return;
    setActiveImageIndex((prev) => (prev - 1 + galleryImages.length) % galleryImages.length);
  };

  const handleNextImage = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (galleryImages.length <= 1) return;
    setActiveImageIndex((prev) => (prev + 1) % galleryImages.length);
  };

  const handlePrev = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!onSelectArtwork || currentIndex === -1) return;
    const prevIndex = (currentIndex - 1 + artworkList.length) % artworkList.length;
    onSelectArtwork(artworkList[prevIndex]);
  };

  const handleNext = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!onSelectArtwork || currentIndex === -1) return;
    const nextIndex = (currentIndex + 1) % artworkList.length;
    onSelectArtwork(artworkList[nextIndex]);
  };

  useEffect(() => {
    if (!artwork) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') handleNext();
      if (e.key === 'ArrowLeft') handlePrev();
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [artwork, currentIndex, onClose, onSelectArtwork, artworkList]);

  if (!artwork) return null;

  const isAvailable = artwork.status === 'available';

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-[1000] bg-[#FAF9F6] text-[#1F1E1B] overflow-y-auto select-none flex flex-col justify-between"
        role="dialog"
        aria-modal="true"
        aria-label={`Artwork exhibition view: ${artwork.title}`}
        onClick={onClose}
      >
        {/* Top Minimal Navigation Bar with Close Button */}
        <div
          className="sticky top-0 z-50 w-full flex justify-between items-center px-6 md:px-12 py-4 bg-[#FAF9F6]/90 backdrop-blur-xs border-b border-[#E7E2DA]/60"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="text-[10px] font-sans tracking-[0.25em] text-[#6B665E] uppercase font-mono">
            {currentIndex !== -1
              ? `${String(currentIndex + 1).padStart(2, '0')} / ${String(artworkList.length).padStart(2, '0')}`
              : 'SHALAGALLERY'}
          </div>

          {/* Minimal Close Button in Upper-Right Corner */}
          <button
            onClick={onClose}
            className="flex items-center gap-2 py-1.5 px-3.5 border border-[#1F1E1B]/20 hover:border-[#1F1E1B] hover:bg-[#1F1E1B] hover:text-[#FAF9F6] transition-all text-[10px] tracking-[0.25em] uppercase font-semibold cursor-pointer rounded-xs"
            aria-label="Close exhibition view"
          >
            <span>CLOSE</span>
            <X size={15} />
          </button>
        </div>

        {/* Central Exhibition Area: Matching the Reference Screenshot Layout */}
        <div
          className="relative flex-grow flex items-center justify-center px-4 sm:px-8 md:px-14 py-8 md:py-12"
          onClick={onClose}
        >
          {/* Previous Artwork Navigation Arrow */}
          <button
            onClick={handlePrev}
            className="hidden sm:flex absolute left-4 md:left-8 top-1/2 -translate-y-1/2 z-40 p-3 rounded-full bg-white/95 hover:bg-[#1F1E1B] hover:text-[#FAF9F6] text-[#1F1E1B] border border-[#E7E2DA] shadow-md transition-all cursor-pointer transform active:scale-95"
            aria-label="Previous painting"
          >
            <ChevronLeft size={22} strokeWidth={1.5} />
          </button>

          {/* Next Artwork Navigation Arrow */}
          <button
            onClick={handleNext}
            className="hidden sm:flex absolute right-4 md:right-8 top-1/2 -translate-y-1/2 z-40 p-3 rounded-full bg-white/95 hover:bg-[#1F1E1B] hover:text-[#FAF9F6] text-[#1F1E1B] border border-[#E7E2DA] shadow-md transition-all cursor-pointer transform active:scale-95"
            aria-label="Next painting"
          >
            <ChevronRight size={22} strokeWidth={1.5} />
          </button>

          {/* Two-Column Presentation Container */}
          <div
            className="w-full max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-14 items-center"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Left Column: Framed Artwork with Clean White Matting & Multi-Image Gallery */}
            <motion.div
              key={artwork.id}
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-7 flex flex-col justify-center items-center w-full"
            >
              <div className="relative w-full bg-white p-5 sm:p-8 md:p-12 border border-[#E5E0D8] shadow-sm flex items-center justify-center group">
                <img
                  key={activeImageUrl}
                  src={activeImageUrl}
                  alt={`${artwork.title}${galleryImages.length > 1 ? ` — View ${activeImageIndex + 1} of ${galleryImages.length}` : ''}`}
                  decoding="async"
                  className="max-h-[54vh] sm:max-h-[60vh] md:max-h-[64vh] w-auto h-auto object-contain select-none shadow-xs transition-opacity duration-300"
                />

                {galleryImages.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={handlePrevImage}
                      className="absolute left-2 sm:left-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-[#FAF9F6]/90 hover:bg-[#1F1E1B] text-[#1F1E1B] hover:text-[#FAF9F6] border border-[#E7E2DA] shadow-sm transition-all cursor-pointer opacity-85 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100"
                      aria-label="Previous photograph"
                    >
                      <ChevronLeft size={18} strokeWidth={1.5} />
                    </button>

                    <button
                      type="button"
                      onClick={handleNextImage}
                      className="absolute right-2 sm:right-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-[#FAF9F6]/90 hover:bg-[#1F1E1B] text-[#1F1E1B] hover:text-[#FAF9F6] border border-[#E7E2DA] shadow-sm transition-all cursor-pointer opacity-85 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100"
                      aria-label="Next photograph"
                    >
                      <ChevronRight size={18} strokeWidth={1.5} />
                    </button>

                    <div className="absolute bottom-2.5 right-3 px-2.5 py-1 bg-[#FAF9F6]/90 border border-[#E7E2DA] text-[9px] font-mono tracking-[0.2em] text-[#6B665E] uppercase">
                      {String(activeImageIndex + 1).padStart(2, '0')} / {String(galleryImages.length).padStart(2, '0')}
                    </div>
                  </>
                )}
              </div>

              {/* Clickable Thumbnail Strip (shown when artwork has multiple photographs) */}
              {galleryImages.length > 1 && (
                <div className="w-full mt-3.5 flex items-center justify-start sm:justify-center gap-2.5 overflow-x-auto pb-1 px-1">
                  {galleryImages.map((img, idx) => {
                    const isActive = idx === activeImageIndex;
                    return (
                      <button
                        key={`${img.url}-${idx}`}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveImageIndex(idx);
                        }}
                        aria-label={`View photograph ${idx + 1} of ${galleryImages.length}`}
                        aria-pressed={isActive}
                        className={`relative shrink-0 w-14 h-14 sm:w-16 sm:h-16 bg-white p-1 border transition-all cursor-pointer ${
                          isActive
                            ? 'border-[#8C7B50] ring-1 ring-[#8C7B50] shadow-xs opacity-100'
                            : 'border-[#E5E0D8] opacity-65 hover:opacity-100 hover:border-[#8C7B50]/60'
                        }`}
                      >
                        <img
                          src={img.url}
                          alt={`${artwork.title} thumbnail ${idx + 1}`}
                          loading="lazy"
                          decoding="async"
                          className="w-full h-full object-cover select-none"
                        />
                      </button>
                    );
                  })}
                </div>
              )}
            </motion.div>

            {/* Right Column: Information Panel (Matching Reference Screenshot Exactly) */}
            <div className="lg:col-span-5 text-left flex flex-col justify-center">
              {/* Category / Medium Tag */}
              <span className="text-[10px] sm:text-[11px] font-sans tracking-[0.3em] uppercase font-medium text-[#8C7B50] mb-2 block">
                {artwork.category ? artwork.category.toUpperCase() : 'ORIGINAL ARTWORK'}
              </span>

              {/* Title in Uppercase */}
              <h2 className="font-sans sm:font-serif uppercase tracking-[0.14em] text-3xl sm:text-4xl lg:text-5xl font-light text-[#1F1E1B] leading-tight mb-6">
                {artwork.title}
              </h2>

              {/* Thin Divider Rule */}
              <div className="w-full h-[1px] bg-[#E7E2DA] mb-6" />

              {/* Structured Metadata Key-Value Rows */}
              <div className="space-y-4 mb-8">
                {/* Dimensions */}
                {artwork.dimensions && (
                  <div className="flex justify-between items-baseline py-1 border-b border-[#E7E2DA]/50">
                    <span className="text-[10px] sm:text-[11px] font-sans tracking-[0.25em] text-[#6B665E] uppercase font-medium">
                      DIMENSIONS
                    </span>
                    <span className="text-xs sm:text-sm font-mono text-[#1F1E1B] font-medium">
                      {artwork.dimensions}
                    </span>
                  </div>
                )}

                {/* Price */}
                <div className="flex justify-between items-baseline py-1 border-b border-[#E7E2DA]/50">
                  <span className="text-[10px] sm:text-[11px] font-sans tracking-[0.25em] text-[#6B665E] uppercase font-medium">
                    PRICE
                  </span>
                  <span className="text-sm sm:text-base font-serif text-[#1F1E1B] font-medium">
                    {artwork.price ? artwork.price : (artwork.status === 'commissioned' ? 'Private Collection' : 'Inquire')}
                  </span>
                </div>

                {/* Availability Status */}
                <div className="flex justify-between items-baseline py-1 border-b border-[#E7E2DA]/50">
                  <span className="text-[10px] sm:text-[11px] font-sans tracking-[0.25em] text-[#6B665E] uppercase font-medium">
                    AVAILABILITY STATUS
                  </span>
                  <span className="text-[10px] sm:text-[11px] font-sans tracking-[0.25em] text-[#8C7B50] uppercase font-semibold">
                    {isAvailable ? 'FOR SALE' : 'COMMISSIONED'}
                  </span>
                </div>

                {/* Framing (if provided) */}
                {artwork.framing && (
                  <div className="flex justify-between items-baseline py-1 border-b border-[#E7E2DA]/50">
                    <span className="text-[10px] sm:text-[11px] font-sans tracking-[0.25em] text-[#6B665E] uppercase font-medium">
                      FRAMING
                    </span>
                    <span className="text-[10px] sm:text-[11px] font-sans tracking-[0.25em] text-[#1F1E1B] uppercase font-medium">
                      {artwork.framing}
                    </span>
                  </div>
                )}
              </div>

              {/* Prominent Action Button: Matching "INQUIRE ABOUT ACQUISITION" in Reference */}
              <button
                onClick={() => {
                  onClose();
                  onInquire(artwork);
                }}
                className="w-full bg-[#1F1E1B] text-[#FAF9F6] hover:bg-[#8C7B50] transition-colors py-4 px-6 font-sans text-[11px] tracking-[0.25em] uppercase font-semibold flex items-center justify-center gap-2.5 cursor-pointer shadow-xs active:scale-[0.99]"
              >
                <span>INQUIRE ABOUT ACQUISITION</span>
                <MessageSquare size={14} className="opacity-80" />
              </button>

              {/* Bottom Navigation Indicators & Mobile Arrow Controls */}
              <div className="flex justify-between items-center mt-8 pt-4">
                {/* Pagination Ring Indicator (matching reference screenshot circle) */}
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-full border border-[#1F1E1B]/30 flex items-center justify-center">
                    <div className="w-1.5 h-1.5 rounded-full bg-[#1F1E1B]" />
                  </div>
                  <span className="text-[9px] font-mono text-[#6B665E] tracking-widest uppercase">
                    {currentIndex + 1} OF {artworkList.length}
                  </span>
                </div>

                {/* Mobile Previous / Next Arrows */}
                <div className="sm:hidden flex items-center gap-2">
                  <button
                    onClick={handlePrev}
                    className="p-2 rounded-full border border-[#E7E2DA] bg-white text-[#1F1E1B] hover:bg-[#1F1E1B] hover:text-white"
                    aria-label="Previous artwork"
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <button
                    onClick={handleNext}
                    className="p-2 rounded-full border border-[#E7E2DA] bg-white text-[#1F1E1B] hover:bg-[#1F1E1B] hover:text-white"
                    aria-label="Next artwork"
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </AnimatePresence>
  );
};
