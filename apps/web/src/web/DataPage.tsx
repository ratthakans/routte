'use client';
// /data needs toasts; the toaster stays out of the shared public chunk.
import { Toaster } from 'sonner';
import DataProduct from '@/views/DataProduct';

const DataPage = () => (
  <>
    <DataProduct />
    <Toaster theme="dark" position="top-center" />
  </>
);

export default DataPage;
