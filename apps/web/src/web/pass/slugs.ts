import { SAMPLE_ROUTE } from '@/lib/passSample';

// Pass pages prerendered at build time, with the static sample data as their first paint.
// Replace with a build-time fetch of pass_route_public once there are live routes.
export const PASS_SLUGS: string[] = [SAMPLE_ROUTE.slug];
