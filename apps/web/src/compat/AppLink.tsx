'use client';
import type { AnchorHTMLAttributes } from 'react';

/** A link to something outside the public site (e.g. /demo, still served by the current app): a normal navigation. */
const AppLink = ({ to, ...rest }: { to: string } & AnchorHTMLAttributes<HTMLAnchorElement>) => <a href={to} {...rest} />;
export default AppLink;
