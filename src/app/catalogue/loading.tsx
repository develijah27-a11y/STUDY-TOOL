export default function CatalogueLoading() {
  return (
    <div className="container mx-auto px-4 sm:px-6 py-8 max-w-6xl space-y-5">
      <div className="h-14 rounded-2xl skeleton-shimmer" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="h-52 rounded-2xl skeleton-shimmer" />
        <div className="h-52 rounded-2xl skeleton-shimmer" />
        <div className="h-52 rounded-2xl skeleton-shimmer" />
      </div>
    </div>
  );
}
