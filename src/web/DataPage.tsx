// /data needs toasts; the toaster stays out of the shared public chunk.
import { Toaster } from 'sonner';
import DataProduct from '@/pages/DataProduct';

const DataPage = () => (
  <>
    <DataProduct />
    <Toaster theme="dark" position="top-center" />
  </>
);

export default DataPage;
