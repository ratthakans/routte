import { useContext } from 'react';
import type { AnchorHTMLAttributes } from 'react';
import { Link, UNSAFE_NavigationContext } from 'react-router-dom';

/**
 * A link to a page that lives in the member app, not in the prerendered public site.
 * On the public site (router basename '/en' or '/th') that page is a different
 * bundle, so it must be a normal navigation; inside the member app it stays a router link.
 */
const AppLink = ({ to, ...rest }: { to: string } & AnchorHTMLAttributes<HTMLAnchorElement>) => {
  const { basename } = useContext(UNSAFE_NavigationContext);
  return basename && basename !== '/' ? <a href={to} {...rest} /> : <Link to={to} {...rest} />;
};

export default AppLink;
