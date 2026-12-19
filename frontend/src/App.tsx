import { BrowserRouter, Route, Routes } from 'react-router';
import { Layout } from './components/Layout';
import { CatalogPage } from './pages/CatalogPage';
import { DashboardPage } from './pages/DashboardPage';
import { ProductPage } from './pages/ProductPage';
import { StoresPage } from './pages/StoresPage';
import { Empty } from './components/ui';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<CatalogPage />} />
          <Route path="products/:id" element={<ProductPage />} />
          <Route path="stores" element={<StoresPage />} />
          <Route path="dashboard" element={<DashboardPage />} />
          <Route path="*" element={<Empty>Page not found.</Empty>} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
