'use client';
import { useLocation } from "react-router-dom";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import PageMeta from "@/components/seo/PageMeta";

const NotFound = () => {
  const { t } = useTranslation();
  const location = useLocation();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted">
      <PageMeta path={location.pathname} title={`${t('system.notFound')} | Routte`} description={t('system.notFound')} noindex />
      <div className="text-center">
        <h1 className="mb-4 text-4xl font-bold">404</h1>
        <p className="mb-4 text-xl text-muted-foreground">{t('system.notFound')}</p>
        <a href="/" className="text-primary underline hover:text-primary/90">
          {t('system.returnHome')}
        </a>
      </div>
    </div>
  );
};

export default NotFound;
