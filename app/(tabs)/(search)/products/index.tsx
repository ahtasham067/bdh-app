// Search results and all products (/products[?search=&category=&brand=&sort=&min=&max=]).
import { ProductList } from '@/components/catalog/ProductList';

export default function ProductsScreen() {
  return <ProductList page={{ kind: 'all' }} />;
}
