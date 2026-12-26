"use client";

import { useState, useEffect } from 'react';
import { fileUrl } from '@/components/RevisionBadge';

const currentUserId = () => {
    try {
        const user = JSON.parse(localStorage.getItem('user') || 'null');
        return user && user._id ? user._id : 'guest';
    } catch {
        return 'guest';
    }
};

export default function PosterNotification() {
    const [poster, setPoster] = useState(null);
    const [isOpen, setIsOpen] = useState(false);
    const [imageLoading, setImageLoading] = useState(true);
    const [imageError, setImageError] = useState(false);

    useEffect(() => {
        const checkPoster = async () => {
            try {
                // Already dismissed this session for this user
                if (sessionStorage.getItem('poster_dismissed_for') === currentUserId()) return;

                const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/posters/active`);
                if (!res.ok) return;
                const data = await res.json();

                if (data && data.imageUrl) {
                    // A new poster starts with a fresh loading state
                    setImageLoading(true);
                    setImageError(false);
                    setPoster(data);
                    setIsOpen(true);
                }
            } catch {
                // The announcement is optional: never break the page over it
            }
        };

        checkPoster();
    }, []);

    const closePoster = () => {
        setIsOpen(false);
        sessionStorage.setItem('poster_dismissed_for', currentUserId());
    };

    // Escape closes the announcement
    useEffect(() => {
        if (!isOpen) return undefined;
        const onKey = (e) => { if (e.key === 'Escape') closePoster(); };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [isOpen]);

    if (!poster || !isOpen) return null;

    // Stored as a full URL on the API (or, for very old posters, a path under /uploads)
    const src = /^https?:\/\//i.test(poster.imageUrl)
        ? poster.imageUrl
        : fileUrl(poster.imageUrl.startsWith('uploads/') || poster.imageUrl.startsWith('/uploads/')
            ? poster.imageUrl.replace(/^\//, '')
            : `uploads/${poster.imageUrl}`);

    return (
        <div
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm animate-fade-in"
            onClick={(e) => { if (e.target === e.currentTarget) closePoster(); }}
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="poster-title"
                className="relative w-full max-w-sm overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-slate-200 animate-zoom-in"
            >
                {/* Header */}
                <div className="flex items-center justify-between px-4 py-2 border-b border-slate-100 bg-slate-50/50">
                    <span id="poster-title" className="text-[10px] font-bold uppercase tracking-widest text-slate-600">Special Announcement</span>
                    <button
                        type="button"
                        onClick={closePoster}
                        aria-label="Close announcement"
                        className="rounded-full p-1 text-slate-500 hover:bg-slate-200 hover:text-slate-700 transition-colors"
                    >
                        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                    </button>
                </div>

                {/* Poster Content */}
                <div className="p-1 relative min-h-[200px] flex items-center justify-center bg-slate-50">
                    {imageLoading && !imageError && (
                        <div className="absolute inset-0 z-10 flex items-center justify-center bg-slate-50 animate-pulse">
                            <div className="flex flex-col items-center gap-2">
                                <svg className="h-8 w-8 text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                                </svg>
                                <span className="text-[10px] font-medium text-slate-600">Loading Announcement...</span>
                            </div>
                        </div>
                    )}
                    {imageError ? (
                        <p className="px-6 py-10 text-center text-sm text-slate-600">
                            The announcement image could not be loaded.
                        </p>
                    ) : (
                        <img
                            src={src}
                            alt="Special announcement from the journal"
                            onLoad={() => setImageLoading(false)}
                            onError={() => { setImageLoading(false); setImageError(true); }}
                            className={`w-full h-auto rounded-xl object-cover shadow-inner transition-opacity duration-500 ${imageLoading ? 'opacity-0' : 'opacity-100'}`}
                        />
                    )}
                </div>

                {/* Footer / Close Button */}
                <div className="p-3 text-center">
                    <button
                        type="button"
                        onClick={closePoster}
                        className="w-full rounded-xl bg-slate-900 py-2.5 text-xs font-bold text-white transition hover:bg-slate-800 active:scale-[0.98]"
                    >
                        Got it, Thanks!
                    </button>
                </div>
            </div>
        </div>
    );
}
