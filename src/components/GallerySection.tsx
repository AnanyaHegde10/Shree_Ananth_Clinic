import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { GalleryImageItem } from '../types.ts';
import { ClinicImage } from './ClinicImage.tsx';

interface GallerySectionProps {
  images: GalleryImageItem[];
}

export function GallerySection({ images }: GallerySectionProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);

  const categories = ['All', ...Array.from(new Set(images.map((img) => img.category)))];
  const filtered =
    selectedCategory === 'All' ? images : images.filter((img) => img.category === selectedCategory);

  useEffect(() => {
    if (lightboxIdx === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxIdx(null);
      if (e.key === 'ArrowRight') {
        setLightboxIdx((prev) => (prev === null ? null : (prev + 1) % filtered.length));
      }
      if (e.key === 'ArrowLeft') {
        setLightboxIdx((prev) =>
          prev === null ? null : (prev - 1 + filtered.length) % filtered.length,
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxIdx, filtered.length]);

  return (
    <section id="gallery" className="py-16 lg:py-24 bg-[#FAF8F5] border-b border-[#1C241E]/10">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
          <div>
            <p className="text-xs sm:text-sm font-medium text-[#14532D] mb-2">Clinic Gallery</p>
            <h2 className="font-editorial text-3xl sm:text-4xl font-semibold tracking-tight text-[#1C241E] [text-wrap:balance]">
              Inside Shree Ananth Clinic.
            </h2>
          </div>

          {categories.length > 2 && (
            <div className="flex flex-wrap items-center gap-1 p-1 bg-[#EFECE6] rounded-lg border border-[#1C241E]/10 self-start">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setSelectedCategory(cat);
                    setLightboxIdx(null);
                  }}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    selectedCategory === cat
                      ? 'bg-white text-[#1C241E] shadow-xs'
                      : 'text-[#465148] hover:text-[#1C241E]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          )}
        </div>

        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-[#1C241E]/10 bg-white p-10 text-center text-sm text-[#465148]">
            No clinic photographs in this category yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filtered.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setLightboxIdx(idx)}
                className={`group flex flex-col h-full text-left rounded-2xl overflow-hidden border border-[#1C241E]/10 bg-white cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14532D] ${
                  idx === 0 && filtered.length >= 4 ? 'sm:col-span-2 lg:col-span-2' : ''
                }`}
              >
                <div
                  className={`w-full overflow-hidden bg-[#ECE9E1] ${
                    idx === 0 && filtered.length >= 4
                      ? 'aspect-[16/9]'
                      : idx === 1 && filtered.length >= 4
                        ? 'aspect-[4/3] lg:aspect-auto lg:flex-1 lg:min-h-[260px]'
                        : 'aspect-[4/3]'
                  }`}
                >
                  <ClinicImage
                    src={item.image_url}
                    alt={item.title}
                    className="w-full h-full object-cover object-left transition-transform duration-300 group-hover:scale-[1.03]"
                    fallbackTitle={item.title}
                  />
                </div>
                <div className="p-4 sm:p-5 shrink-0">
                  <div className="text-xs text-[#465148] mb-1">{item.category}</div>
                  <div className="text-sm sm:text-base font-semibold text-[#1C241E]">{item.title}</div>
                  <p className="text-xs text-[#465148] mt-1 line-clamp-1">{item.caption}</p>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {lightboxIdx !== null && filtered[lightboxIdx] && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={filtered[lightboxIdx].title}
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4 sm:p-8"
        >
          <button
            type="button"
            onClick={() => setLightboxIdx(null)}
            aria-label="Close image preview"
            className="absolute top-4 right-4 w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          {filtered.length > 1 && (
            <>
              <button
                type="button"
                onClick={() =>
                  setLightboxIdx((lightboxIdx - 1 + filtered.length) % filtered.length)
                }
                aria-label="Previous photograph"
                className="absolute left-3 sm:left-6 w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => setLightboxIdx((lightboxIdx + 1) % filtered.length)}
                aria-label="Next photograph"
                className="absolute right-3 sm:right-6 w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </>
          )}

          <div className="max-w-4xl w-full">
            <div className="rounded-xl overflow-hidden bg-black">
              <ClinicImage
                src={filtered[lightboxIdx].image_url}
                alt={filtered[lightboxIdx].title}
                className="w-full max-h-[75vh] object-contain mx-auto"
              />
            </div>
            <div className="mt-4 text-center text-white">
              <div className="text-base font-semibold">{filtered[lightboxIdx].title}</div>
              <p className="text-sm text-white/75 mt-1">{filtered[lightboxIdx].caption}</p>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
