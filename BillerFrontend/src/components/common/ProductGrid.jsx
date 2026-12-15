import ProductCard from './ProductCard.jsx';

/**
 * Responsive product catalogue grid.
 * `lines` is the current cart so each tile can show its in-cart quantity.
 */
export default function ProductGrid({ products = [], lines = [], language = 'en', onAdd, className = '' }) {
  return (
    <div className={`grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 ${className}`}>
      {products.map((product) => (
        <ProductCard
          key={product.id}
          product={product}
          language={language}
          inCartQty={lines.find((line) => line.productId === product.id)?.qty || 0}
          onAdd={onAdd}
        />
      ))}
    </div>
  );
}
