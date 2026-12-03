// Build-time switches of the public site (VITE_*). All off by default.

/** The AI route product (AI routes, Explore, Passport, Pro) is cut from the public site for the pilot; its code stays. */
export const AI_PRODUCT = import.meta.env.VITE_PUBLIC_AI_PRODUCT === 'on';
