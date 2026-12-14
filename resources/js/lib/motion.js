export const ease = {
    precise: [0.2, 0.03, 0.02, 0.99],
    standard: [0.2, 0, 0, 1],
    exit: [0.4, 0, 1, 1],
};

export const duration = {
    instant: 0.12,
    fast: 0.2,
    base: 0.32,
    slow: 0.6,
    reveal: 0.8,
};

export const transition = {
    fast: { duration: duration.fast, ease: ease.precise },
    base: { duration: duration.base, ease: ease.precise },
    slow: { duration: duration.slow, ease: ease.precise },
    reveal: { duration: duration.reveal, ease: ease.precise },
    exit: { duration: duration.fast, ease: ease.exit },
};

/**
 * Motion tiers keep operational screens fast: "operational" never exceeds the
 * fast/base durations and skips scroll-driven reveals; "expressive" is reserved
 * for Landing, Auth and dashboard hero areas.
 */
export const tiers = {
    operational: { enter: transition.fast, layout: transition.base, stagger: 0.03, distance: 4 },
    expressive: { enter: transition.reveal, layout: transition.slow, stagger: 0.1, distance: 16 },
};

export const variants = {
    fadeIn: {
        hidden: { opacity: 0 },
        visible: { opacity: 1, transition: transition.base },
    },
    fadeUp: (tier = 'operational') => ({
        hidden: { opacity: 0, y: tiers[tier].distance },
        visible: { opacity: 1, y: 0, transition: tiers[tier].enter },
    }),
    revealClip: {
        hidden: { opacity: 0, y: '0.25em', clipPath: 'inset(0 0 100% 0)' },
        visible: { opacity: 1, y: 0, clipPath: 'inset(0 0 0% 0)', transition: transition.reveal },
    },
    stagger: (tier = 'operational') => ({
        hidden: {},
        visible: { transition: { staggerChildren: tiers[tier].stagger } },
    }),
};
